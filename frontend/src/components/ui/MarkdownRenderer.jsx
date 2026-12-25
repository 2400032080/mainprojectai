import { useMemo } from 'react';
// Minimal inline markdown renderer for AI answers: headings, bold, italics,
// inline code, code blocks, unordered/ordered lists, and paragraphs.
function renderInline(text) {
    const nodes = [];
    const regex = /(\*\*\*(.+?)\*\*\*|\*\*(.+?)\*\*|\*(.+?)\*|`(.+?)`)/g;
    let last = 0;
    let m;
    let key = 0;
    while ((m = regex.exec(text)) !== null) {
        if (m.index > last)
            nodes.push(text.slice(last, m.index));
        if (m[2] !== undefined)
            nodes.push(<strong key={key++}><em>{m[2]}</em></strong>);
        else if (m[3] !== undefined)
            nodes.push(<strong key={key++}>{m[3]}</strong>);
        else if (m[4] !== undefined)
            nodes.push(<em key={key++}>{m[4]}</em>);
        else if (m[5] !== undefined)
            nodes.push(<code key={key++} className="rounded bg-gray-100 border border-line px-1.5 py-0.5 text-[0.8em] font-medium">{m[5]}</code>);
        last = m.index + m[0].length;
    }
    if (last < text.length)
        nodes.push(text.slice(last));
    return nodes;
}
export default function MarkdownRenderer({ content }) {
    const blocks = useMemo(() => {
        const out = [];
        const lines = content.split('\n');
        let i = 0;
        let key = 0;
        while (i < lines.length) {
            const line = lines[i];
            if (line.trim().startsWith('```')) {
                const lang = line.trim().slice(3).trim();
                const buf = [];
                i++;
                while (i < lines.length && !lines[i].trim().startsWith('```')) {
                    buf.push(lines[i]);
                    i++;
                }
                i++;
                out.push(<pre key={key++} className="my-3 rounded-lg bg-gray-950 text-gray-100 p-4 overflow-x-auto text-[13px] leading-relaxed">
            {lang && <div className="text-[11px] uppercase tracking-wider text-gray-400 mb-2">{lang}</div>}
            <code>{buf.join('\n')}</code>
          </pre>);
                continue;
            }
            const h = /^(#{1,4})\s+(.*)$/.exec(line);
            if (h) {
                const level = h[1].length;
                const cls = [
                    'text-xl font-bold mt-4 mb-2',
                    'text-lg font-bold mt-4 mb-2',
                    'text-base font-semibold mt-3 mb-2',
                    'text-sm font-semibold mt-3 mb-1.5',
                ][level - 1];
                out.push(<div key={key++} className={cls}>{renderInline(h[2])}</div>);
                i++;
                continue;
            }
            if (/^\s*[-*+]\s+/.test(line)) {
                const items = [];
                while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
                    items.push(lines[i].replace(/^\s*[-*+]\s+/, ''));
                    i++;
                }
                out.push(<ul key={key++} className="my-2 space-y-1.5 list-disc pl-5">
            {items.map((it, idx) => <li key={idx} className="leading-relaxed">{renderInline(it)}</li>)}
          </ul>);
                continue;
            }
            if (/^\s*\d+[.)]\s+/.test(line)) {
                const items = [];
                while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
                    items.push(lines[i].replace(/^\s*\d+[.)]\s+/, ''));
                    i++;
                }
                out.push(<ol key={key++} className="my-2 space-y-1.5 list-decimal pl-5">
            {items.map((it, idx) => <li key={idx} className="leading-relaxed">{renderInline(it)}</li>)}
          </ol>);
                continue;
            }
            if (line.trim() === '') {
                i++;
                continue;
            }
            const buf = [];
            while (i < lines.length && lines[i].trim() !== '' && !/^(#{1,4})\s|^\s*[-*+]\s|^\s*\d+[.)]\s|^\s*```/.test(lines[i])) {
                buf.push(lines[i]);
                i++;
            }
            out.push(<p key={key++} className="my-2 leading-relaxed first:mt-0">{renderInline(buf.join(' '))}</p>);
        }
        return out;
    }, [content]);
    return (<div className="text-[15px]">
      {blocks.length > 0 ? blocks : <p className="leading-relaxed text-gray-500 italic">Empty response.</p>}
    </div>);
}
