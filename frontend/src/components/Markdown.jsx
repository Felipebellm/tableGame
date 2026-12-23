import { useMemo } from 'react'

/**
 * The small Markdown the rule texts use: paragraphs, **bold**, *italic*, "- " lists, "#" headings
 * and "| a | b |" tables. Builds React elements, never HTML, so no text can inject markup.
 * List items may be separated by blank lines, as the 5e-bits texts are; they still form one list.
 */
export default function Markdown({ text, lang, className = '' }) {
  const blocks = useMemo(() => parse(text ?? ''), [text])
  return (
    <div lang={lang} className={`grid grid-cols-1 gap-1.5 ${className}`}>
      {blocks.map(renderBlock)}
    </div>
  )
}

const TABLE_ROW = /^\|.*\|$/
const TABLE_RULE = /^\|(\s*:?-{3,}:?\s*\|)+$/
const LIST_ITEM = /^[-*] +/
const HEADING = /^(#{1,4}) +(.*)$/

function parse(text) {
  const blocks = []
  let paragraph = []

  const flush = () => {
    if (paragraph.length > 0) {
      blocks.push({ type: 'p', text: paragraph.join(' ') })
      paragraph = []
    }
  }

  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim()
    const last = blocks.at(-1)

    if (line === '') {
      flush()
    } else if (TABLE_ROW.test(line)) {
      flush()
      if (last?.type === 'table' && !last.closed) {
        if (!TABLE_RULE.test(line)) {
          last.rows.push(cells(line))
        }
      } else {
        blocks.push({ type: 'table', rows: [cells(line)] })
      }
      continue
    } else if (LIST_ITEM.test(line)) {
      flush()
      if (last?.type === 'ul') {
        last.items.push(line.replace(LIST_ITEM, ''))
      } else {
        blocks.push({ type: 'ul', items: [line.replace(LIST_ITEM, '')] })
      }
    } else if (HEADING.test(line)) {
      flush()
      blocks.push({ type: 'h', text: line.match(HEADING)[2] })
    } else {
      paragraph.push(line)
    }

    // Any line that isn't a table row ends the table.
    if (last?.type === 'table') {
      last.closed = true
    }
  }
  flush()
  return blocks
}

const cells = (line) =>
  line
    .slice(1, -1)
    .split('|')
    .map((cell) => cell.trim())

function renderBlock(block, index) {
  switch (block.type) {
    case 'h':
      return (
        <h3 key={index} className="mt-1 text-h3 text-fg-strong">
          {inline(block.text)}
        </h3>
      )
    case 'ul':
      return (
        <ul key={index} className="grid list-disc gap-0.5 pl-3 marker:text-ornament">
          {block.items.map((item, itemIndex) => (
            <li key={itemIndex}>{inline(item)}</li>
          ))}
        </ul>
      )
    case 'table': {
      const [head, ...body] = block.rows
      return (
        // Wide tables scroll sideways inside their box instead of widening the page.
        <div key={index} className="overflow-x-auto rounded-md border border-line-soft">
          <table className="w-full border-collapse text-left text-body-sm tabular-nums">
            <thead className="bg-sunken">
              <tr>
                {head.map((cell, cellIndex) => (
                  <th key={cellIndex} scope="col" className="px-1 py-0.5 font-semibold text-fg-strong">
                    {inline(cell)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line-soft">
              {body.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {row.map((cell, cellIndex) => (
                    <td key={cellIndex} className="px-1 py-0.5 align-top">
                      {inline(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
    }
    default:
      return (
        <p key={index} className="max-w-prose">
          {inline(block.text)}
        </p>
      )
  }
}

/** **bold** and *italic* inside a line. Anything else stays plain text. */
function inline(text) {
  return text.split(/(\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/g).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={index} className="font-semibold text-fg-strong">
          {part.slice(2, -2)}
        </strong>
      )
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return <em key={index}>{part.slice(1, -1)}</em>
    }
    return part
  })
}
