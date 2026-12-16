import React from 'react';
import { renderMathHtml } from './katex';

export function renderInline(text: string, katexReady: boolean): React.ReactNode[] {
  const tokenRegex =
    /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$(?!\s)([^$\n]+?)(?<!\s)\$|\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`)/g;

  const parts = text.split(tokenRegex);
  const result: React.ReactNode[] = [];

  for (let idx = 0; idx < parts.length; idx++) {
    const part = parts[idx];
    if (!part) continue;

    if (
      idx > 0 &&
      parts[idx - 1]?.startsWith('$') &&
      parts[idx - 1]?.endsWith('$') &&
      !parts[idx - 1]?.startsWith('$$') &&
      parts[idx - 1].slice(1, -1) === part
    ) {
      continue;
    }

    if (
      (part.startsWith('$$') && part.endsWith('$$')) ||
      (part.startsWith('\\[') && part.endsWith('\\]'))
    ) {
      const tex = part.slice(2, -2);
      const html = katexReady ? renderMathHtml(tex, true) : null;
      result.push(
        html ? (
          <span
            key={idx}
            className="math-display"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        ) : (
          <code key={idx} className="inline-code">
            {tex}
          </code>
        )
      );
      continue;
    }

    if (part.startsWith('\\(') && part.endsWith('\\)')) {
      const tex = part.slice(2, -2);
      const html = katexReady ? renderMathHtml(tex, false) : null;
      result.push(
        html ? (
          <span
            key={idx}
            className="math-inline"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        ) : (
          <code key={idx} className="inline-code">
            {tex}
          </code>
        )
      );
      continue;
    }

    if (part.startsWith('$') && part.endsWith('$') && part.length > 2) {
      const tex = part.slice(1, -1);
      const looksLikeCurrency = /^\d[\d,.]*$/.test(tex.trim());
      if (!looksLikeCurrency && katexReady) {
        const html = renderMathHtml(tex, false);
        if (html) {
          result.push(
            <span
              key={idx}
              className="math-inline"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          );
          continue;
        }
      }
      result.push(<React.Fragment key={idx}>{part}</React.Fragment>);
      continue;
    }

    if (part.startsWith('**') && part.endsWith('**')) {
      result.push(<strong key={idx}>{part.slice(2, -2)}</strong>);
      continue;
    }

    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      result.push(<em key={idx}>{part.slice(1, -1)}</em>);
      continue;
    }

    if (part.startsWith('`') && part.endsWith('`')) {
      result.push(
        <code key={idx} className="inline-code">
          {part.slice(1, -1)}
        </code>
      );
      continue;
    }

    result.push(<React.Fragment key={idx}>{part}</React.Fragment>);
  }

  return result;
}

export function renderFormattedText(text: string, katexReady: boolean) {
  const lines = text.split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (trimmed.startsWith('```')) {
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push(
        <pre key={`code-${i}`} className="md-code-block">
          <code>{codeLines.join('\n')}</code>
        </pre>
      );
      continue;
    }

    if (trimmed === '$$' || trimmed === '\\[') {
      const endToken = trimmed === '$$' ? '$$' : '\\]';
      const mathLines: string[] = [];
      i++;
      while (i < lines.length && lines[i].trim() !== endToken) {
        mathLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      const tex = mathLines.join('\n');
      const html = katexReady ? renderMathHtml(tex, true) : null;
      blocks.push(
        html ? (
          <div
            key={`math-${i}`}
            className="math-block"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        ) : (
          <pre key={`math-${i}`} className="md-code-block">
            <code>{tex}</code>
          </pre>
        )
      );
      continue;
    }

    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      const tableLines: string[] = [];
      while (
        i < lines.length &&
        lines[i].trim().startsWith('|') &&
        lines[i].trim().endsWith('|')
      ) {
        tableLines.push(lines[i].trim());
        i++;
      }

      if (tableLines.length >= 2) {
        const parseRow = (row: string) =>
          row
            .slice(1, -1)
            .split('|')
            .map((cell) => cell.trim());

        const headers = parseRow(tableLines[0]);
        const isSeparator = /^\|?[\s:-]+\|/.test(tableLines[1]);
        const bodyRows = tableLines.slice(isSeparator ? 2 : 1).map(parseRow);

        blocks.push(
          <div key={`tbl-${i}`} className="md-table-wrap">
            <table className="md-table">
              <thead>
                <tr>
                  {headers.map((h, idx) => (
                    <th key={idx}>{renderInline(h, katexReady)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {bodyRows.map((row, rIdx) => (
                  <tr key={rIdx}>
                    {headers.map((_, cIdx) => (
                      <td key={cIdx}>{renderInline(row[cIdx] || '', katexReady)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
        continue;
      }
    }

    if (/^---+$/.test(trimmed)) {
      blocks.push(<hr key={`hr-${i}`} className="md-hr" />);
      i++;
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = Math.min(3, headingMatch[1].length);
      blocks.push(
        <div key={`h-${i}`} className={`md-heading md-h${level}`}>
          {renderInline(headingMatch[2], katexReady)}
        </div>
      );
      i++;
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      const listItems: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        listItems.push(lines[i].trim().replace(/^[-*]\s+/, ''));
        i++;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="md-list">
          {listItems.map((item, idx) => (
            <li key={idx}>{renderInline(item, katexReady)}</li>
          ))}
        </ul>
      );
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const listItems: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        listItems.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }
      blocks.push(
        <ol key={`ol-${i}`} className="md-list">
          {listItems.map((item, idx) => (
            <li key={idx}>{renderInline(item, katexReady)}</li>
          ))}
        </ol>
      );
      continue;
    }

    blocks.push(
      <div key={`p-${i}`} style={{ minHeight: trimmed === '' ? '0.6rem' : undefined }}>
        {renderInline(line, katexReady)}
      </div>
    );
    i++;
  }

  return blocks;
}