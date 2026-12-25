import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, CheckCircle2, Circle, Flame, Plus, Target, Trash2, } from 'lucide-react';
import EmptyState from '@/components/ui/EmptyState';
import { getPlanner, updatePlannerGoal, createPlannerTask, updatePlannerTask, deletePlannerTask, getErrorMessage, } from '@/services/api';
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export default function StudyPlanner() {
    const [goal, setGoal] = useState(3);
    const [tasks, setTasks] = useState([]);
    const [newTitle, setNewTitle] = useState('');
    const [newDay, setNewDay] = useState(0);
    const [loading, setLoading] = useState(true);
    const [adding, setAdding] = useState(false);
    const [savingGoal, setSavingGoal] = useState(false);
    const [busyTaskIds, setBusyTaskIds] = useState(new Set());
    const [error, setError] = useState('');
    // --------------------------------------------------
    // Load planner from authenticated backend
    // --------------------------------------------------
    useEffect(() => {
        let cancelled = false;
        async function loadPlanner() {
            try {
                setLoading(true);
                setError('');
                const data = await getPlanner();
                if (cancelled)
                    return;
                setGoal(data.goal);
                setTasks(data.tasks);
            }
            catch (err) {
                if (!cancelled) {
                    setError(getErrorMessage(err));
                }
            }
            finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        }
        loadPlanner();
        return () => {
            cancelled = true;
        };
    }, []);
    // --------------------------------------------------
    // Calculations
    // --------------------------------------------------
    const todayIdx = (new Date().getDay() + 6) % 7;
    const doneCount = tasks.filter((task) => task.done).length;
    const completion = tasks.length
        ? Math.round((doneCount / tasks.length) * 100)
        : 0;
    const goalMet = doneCount >= goal;
    const weekGrid = useMemo(() => {
        return DAYS.map((label, idx) => ({
            label,
            idx,
            isToday: idx === todayIdx,
            items: tasks.filter((task) => task.day === idx),
        }));
    }, [tasks, todayIdx]);
    // --------------------------------------------------
    // Update daily study goal
    // --------------------------------------------------
    const changeGoal = async (amount) => {
        const nextGoal = Math.max(1, Math.min(12, goal + amount));
        if (nextGoal === goal || savingGoal)
            return;
        try {
            setSavingGoal(true);
            setError('');
            const savedGoal = await updatePlannerGoal(nextGoal);
            setGoal(savedGoal);
        }
        catch (err) {
            setError(getErrorMessage(err));
        }
        finally {
            setSavingGoal(false);
        }
    };
    // --------------------------------------------------
    // Add study task
    // --------------------------------------------------
    const addTask = async () => {
        const title = newTitle.trim();
        if (!title || adding)
            return;
        try {
            setAdding(true);
            setError('');
            const createdTask = await createPlannerTask(title, newDay);
            setTasks((previous) => [...previous, createdTask]);
            setNewTitle('');
        }
        catch (err) {
            setError(getErrorMessage(err));
        }
        finally {
            setAdding(false);
        }
    };
    // --------------------------------------------------
    // Toggle task completion
    // --------------------------------------------------
    const toggleTask = async (task) => {
        if (busyTaskIds.has(task.id))
            return;
        setBusyTaskIds((previous) => new Set(previous).add(task.id));
        setError('');
        try {
            const updatedTask = await updatePlannerTask(task.id, !task.done);
            setTasks((previous) => previous.map((item) => item.id === updatedTask.id ? updatedTask : item));
        }
        catch (err) {
            setError(getErrorMessage(err));
        }
        finally {
            setBusyTaskIds((previous) => {
                const next = new Set(previous);
                next.delete(task.id);
                return next;
            });
        }
    };
    // --------------------------------------------------
    // Delete study task
    // --------------------------------------------------
    const removeTask = async (id) => {
        if (busyTaskIds.has(id))
            return;
        setBusyTaskIds((previous) => new Set(previous).add(id));
        setError('');
        try {
            await deletePlannerTask(id);
            setTasks((previous) => previous.filter((task) => task.id !== id));
        }
        catch (err) {
            setError(getErrorMessage(err));
        }
        finally {
            setBusyTaskIds((previous) => {
                const next = new Set(previous);
                next.delete(id);
                return next;
            });
        }
    };
    // --------------------------------------------------
    // Loading state
    // --------------------------------------------------
    if (loading) {
        return (<div className="max-w-6xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-ink">
            Study Planner
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Loading your weekly study schedule...
          </p>
        </div>

        <div className="card p-8 flex items-center justify-center">
          <div className="flex items-center gap-3 text-sm text-gray-500">
            <span className="h-5 w-5 rounded-full border-2 border-primary-500 border-t-transparent animate-spin"/>
            Loading planner data...
          </div>
        </div>
      </div>);
    }
    // --------------------------------------------------
    // Main UI
    // --------------------------------------------------
    return (<div className="max-w-6xl space-y-6">

      {/* Header */}

      <div className="animate-fade-up">
        <div className="flex items-center gap-2 mb-1">
          <h1 className="text-2xl font-bold text-ink">
            Study Planner
          </h1>
        </div>

        <p className="text-sm text-gray-500">
          Plan your week, set a daily goal, and track what you
          have completed. Your progress is saved to your account.
        </p>
      </div>

      {/* Error message */}

      {error && (<div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>)}

      {/* Statistics */}

      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">

        {/* Daily goal */}

        <div className="card p-5 flex items-center gap-4">
          <div className="h-11 w-11 rounded-xl bg-primary-50 text-primary-600 flex items-center justify-center shrink-0">
            <Target className="h-5 w-5"/>
          </div>

          <div>
            <p className="text-sm text-gray-500">
              Daily goal
            </p>

            <div className="flex items-center gap-2">
              <button onClick={() => changeGoal(-1)} disabled={savingGoal || goal <= 1} className="h-6 w-6 rounded border border-line text-gray-500 hover:border-primary-300 hover:text-primary-600 text-xs disabled:opacity-40" aria-label="Decrease daily goal">
                −
              </button>

              <span className="text-xl font-bold">
                {goal} tasks
              </span>

              <button onClick={() => changeGoal(1)} disabled={savingGoal || goal >= 12} className="h-6 w-6 rounded border border-line text-gray-500 hover:border-primary-300 hover:text-primary-600 text-xs disabled:opacity-40" aria-label="Increase daily goal">
                +
              </button>
            </div>

            {savingGoal && (<p className="text-[10px] text-gray-400 mt-1">
                Saving...
              </p>)}
          </div>
        </div>

        {/* Completion */}

        <div className="card p-5 flex items-center gap-4">
          <div className="h-11 w-11 rounded-xl bg-secondary-50 text-secondary-600 flex items-center justify-center shrink-0">
            <CheckCircle2 className="h-5 w-5"/>
          </div>

          <div>
            <p className="text-sm text-gray-500">
              Completion
            </p>

            <p className="text-xl font-bold">
              {completion}%
            </p>

            <div className="w-24 h-1.5 rounded-full bg-gray-100 mt-1 overflow-hidden">
              <div className="h-full rounded-full bg-secondary-500 transition-all duration-500" style={{ width: `${completion}%` }}/>
            </div>
          </div>
        </div>

        {/* Goal status */}

        <div className="card p-5 flex items-center gap-4">
          <div className="h-11 w-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <Flame className="h-5 w-5"/>
          </div>

          <div>
            <p className="text-sm text-gray-500">
              Daily goal status
            </p>

            <p className={`text-xl font-bold ${goalMet ? 'text-secondary-600' : 'text-ink'}`}>
              {doneCount} / {goal}
            </p>

            <p className="text-xs text-gray-400 mt-0.5">
              {goalMet
            ? 'Goal met — great job!'
            : 'Keep going!'}
            </p>
          </div>
        </div>
      </section>

      {/* Add task */}

      <section className="card p-5 sm:p-6">
        <h2 className="font-semibold text-ink mb-4 flex items-center gap-2">
          <Plus className="h-4 w-4 text-primary-500"/>
          Add a study task
        </h2>

        <form className="flex flex-col sm:flex-row gap-3" onSubmit={(e) => {
            e.preventDefault();
            addTask();
        }}>
          <input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="e.g. Review chapter 3 embeddings" aria-label="Task description" maxLength={300} className="input-field flex-1"/>

          <select value={newDay} onChange={(e) => setNewDay(Number(e.target.value))} aria-label="Task day" className="input-field sm:w-40">
            {DAYS.map((day, index) => (<option key={day} value={index}>
                {day}
                {index === todayIdx ? ' (today)' : ''}
              </option>))}
          </select>

          <button type="submit" className="btn-primary shrink-0" disabled={!newTitle.trim() || adding}>
            {adding ? (<>
                <span className="h-4 w-4 rounded-full border-2 border-white border-t-transparent animate-spin"/>
                Adding...
              </>) : (<>
                <Plus className="h-4 w-4"/>
                Add task
              </>)}
          </button>
        </form>
      </section>

      {/* Weekly planner */}

      {tasks.length === 0 ? (<div className="card">
          <EmptyState icon={CalendarDays} title="Your week is empty" description="Add your first study task above to start building your weekly learning schedule."/>
        </div>) : (<section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-7 gap-4">

          {weekGrid.map(({ label, isToday, items }) => (<div key={label} className={`card p-4 min-h-40 ${isToday
                    ? 'ring-1 ring-primary-300 bg-primary-50/30'
                    : ''}`}>
              <div className="flex items-center justify-between mb-3">
                <h3 className={`text-sm font-semibold ${isToday ? 'text-primary-700' : 'text-ink'}`}>
                  {label}
                </h3>

                {isToday && (<span className="text-[10px] font-semibold uppercase tracking-wide text-primary-500 bg-primary-100 rounded-full px-2 py-0.5">
                    Today
                  </span>)}
              </div>

              {items.length === 0 ? (<p className="text-xs text-gray-300">
                  No tasks
                </p>) : (<ul className="space-y-2">
                  {items.map((task) => {
                        const busy = busyTaskIds.has(task.id);
                        return (<li key={task.id} className="group flex items-start gap-2 rounded-lg border border-line bg-white px-2.5 py-2">
                        <button onClick={() => toggleTask(task)} disabled={busy} aria-label={task.done
                                ? `Mark "${task.title}" as pending`
                                : `Mark "${task.title}" as done`} className="shrink-0 mt-0.5 disabled:opacity-40">
                          {task.done ? (<CheckCircle2 className="h-4 w-4 text-secondary-500"/>) : (<Circle className="h-4 w-4 text-gray-300 hover:text-primary-400 transition"/>)}
                        </button>

                        <span className={`flex-1 text-xs leading-relaxed ${task.done
                                ? 'line-through text-gray-400'
                                : 'text-ink'}`}>
                          {task.title}
                        </span>

                        <button onClick={() => removeTask(task.id)} disabled={busy} aria-label={`Delete task: ${task.title}`} className="shrink-0 text-gray-200 hover:text-red-500 opacity-0 group-hover:opacity-100 transition disabled:opacity-30">
                          <Trash2 className="h-3.5 w-3.5"/>
                        </button>
                      </li>);
                    })}
                </ul>)}
            </div>))}

        </section>)}
    </div>);
}
