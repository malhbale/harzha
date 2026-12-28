export function lineError(line: number, message: string) {
  return { error: `Строка ${line}. ${message}`, line };
}

function readTableRow(text: string, start: number, hasTab: boolean): { cells: string[]; end: number } | { error: string } | undefined {
  const cells: string[] = [];
  const quotedCell = /"((?:[^"]|"")*)"/uy;
  const plainCell = /[^\t\n]*/uy;
  let end = start;
  for (;;) {
    if (text[end] === '"') {
      quotedCell.lastIndex = end;
      const match = quotedCell.exec(text);
      const next = text[quotedCell.lastIndex];
      if (!match || (next !== undefined && next !== "\t" && next !== "\n")) {
        return hasTab ? { error: "Проверьте кавычки в ячейках." } : undefined;
      }
      hasTab ||= match[1].includes("\t");
      cells.push(match[1].replaceAll('""', '"'));
      end = quotedCell.lastIndex;
    } else {
      plainCell.lastIndex = end;
      cells.push(plainCell.exec(text)![0]);
      end = plainCell.lastIndex;
    }
    if (text[end] !== "\t") return hasTab ? { cells, end } : undefined;
    hasTab = true;
    end++;
  }
}

// A quoted spreadsheet cell may span several physical lines. For plain
// input each editor supplies its own delimiters, and quotes stay literal.
export function* pastedRows(text: string) {
  const input = text.replace(/\r\n?/gu, "\n");
  const hasTableRows = input.includes("\t");
  let offset = 0;
  let physicalLine = 1;
  while (offset < input.length) {
    const lineNumber = physicalLine;
    const newline = input.indexOf("\n", offset);
    const lineEnd = newline < 0 ? input.length : newline;
    const line = input.slice(offset, lineEnd);
    const hasTab = line.includes("\t");
    const tableRow = line.trim() && (hasTab || (hasTableRows && line.startsWith('"')))
      ? readTableRow(input, offset, hasTab)
      : undefined;
    if (tableRow && "error" in tableRow) {
      yield lineError(lineNumber, tableRow.error);
      return;
    }
    const rowEnd = tableRow?.end ?? lineEnd;
    physicalLine += rowEnd === lineEnd ? 1 : input.slice(offset, rowEnd).split("\n").length;
    offset = rowEnd + 1;
    if (!line.trim()) continue;
    yield { lineNumber, raw: line, cells: tableRow?.cells };
  }
}
