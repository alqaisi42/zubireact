"use client";

import { useMemo, useState } from "react";
import type { ReactNode } from "react";

export type ColumnType = "text" | "number" | "check" | "action";

export type DataTableColumn<T extends Record<string, unknown>> = {
  /** Property name on the row object */
  key: keyof T & string;
  /** Column header label */
  label: string;
  /** Simple type used for filters / formatting */
  type?: ColumnType;
  /** Include this column in CSV export (defaults to true) */
  exportable?: boolean;
  /** Whether column is visible by default (defaults to true) */
  visible?: boolean;
  /** Whether this column header shows sort arrows and triggers onSortChange */
  sortable?: boolean;
};

export type DataTableRenderCell<T extends Record<string, unknown>> = (args: {
  row: T;
  column: DataTableColumn<T>;
  rowIndex: number;
}) => ReactNode;

export type DataTableRenderHeader<T extends Record<string, unknown>> = (args: {
  column: DataTableColumn<T>;
}) => ReactNode;

export type DataTableProps<T extends Record<string, unknown>> = {
  columns: DataTableColumn<T>[];
  rows: T[];
  renderCell?: DataTableRenderCell<T>;
  renderHeader?: DataTableRenderHeader<T>;
  onRowClick?: (row: T) => void;
  pageSize?: number;
  visibleColumns?: Set<string>;
  onVisibleColumnsChange?: (visibleColumns: Set<string>) => void;
  /** Key of the column currently used for sort (e.g. "timeSheetDate") */
  sortColumnKey?: string | null;
  /** Current sort direction */
  sortDirection?: "asc" | "desc";
  /** Called when user clicks sort on a sortable column */
  onSortChange?: (columnKey: string, direction: "asc" | "desc") => void;
};

export function DataTable<T extends Record<string, unknown>>({
  columns,
  rows,
  renderCell,
  renderHeader,
  onRowClick,
  pageSize = 50,
  visibleColumns,
  onVisibleColumnsChange,
  sortColumnKey = null,
  sortDirection = "asc",
  onSortChange,
}: DataTableProps<T>) {
  const [search, setSearch] = useState("");
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [isColumnsOpen, setIsColumnsOpen] = useState(false);
  const [filterColumnKey, setFilterColumnKey] = useState<string | null>(null);
  const [filterValue, setFilterValue] = useState("");
  const [page, setPage] = useState(1);
  
  // Use controlled visibleColumns if provided, otherwise use all columns
  const internalVisibleColumns = visibleColumns ?? new Set(columns.map((c) => c.key));
  const visibleColumnsList = columns.filter((c) => internalVisibleColumns.has(c.key));

  const filteredRows = useMemo(() => {
    const text = search.trim().toLowerCase();
    const filterText = filterValue.trim().toLowerCase();

    return rows.filter((row) => {
      const values = visibleColumnsList.map((c) => String(row[c.key] ?? "")).join(" ");
      const matchesSearch = text
        ? values.toLowerCase().includes(text)
        : true;

      const matchesFilter =
        filterColumnKey && filterText
          ? String(row[filterColumnKey] ?? "")
              .toLowerCase()
              .includes(filterText)
          : true;

      return matchesSearch && matchesFilter;
    });
  }, [rows, visibleColumnsList, search, filterColumnKey, filterValue]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageRows = useMemo(
    () =>
      filteredRows.slice(
        (currentPage - 1) * pageSize,
        currentPage * pageSize,
      ),
    [filteredRows, currentPage],
  );

  function handleDownload() {
    const exportableColumns = visibleColumnsList.filter(
      (c) => c.exportable !== false && c.type !== "action",
    );
    if (!exportableColumns.length) return;

    const header = exportableColumns.map((c) => c.label).join(",");
    const body = filteredRows
      .map((row) =>
        exportableColumns
          .map((c) => {
            const raw = row[c.key];
            if (raw === null || raw === undefined) return "";
            const text = String(raw).replace(/"/g, '""');
            return `"${text}"`;
          })
          .join(","),
      )
      .join("\n");

    const csv = `${header}\n${body}`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", "table.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  function toggleColumnVisibility(columnKey: string) {
    if (!onVisibleColumnsChange) return;
    const newSet = new Set(internalVisibleColumns);
    if (newSet.has(columnKey)) {
      newSet.delete(columnKey);
    } else {
      newSet.add(columnKey);
    }
    onVisibleColumnsChange(newSet);
  }

  return (
    <div className="w-full">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="relative w-64">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2">
            <svg
              className="h-4 w-4 text-zinc-400"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
          </span>
          <input
            type="text"
            placeholder="Search..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded border border-zinc-300 bg-white px-7 py-1.5 text-sm text-zinc-900 shadow-sm focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
          />
        </div>

        <div className="flex items-center gap-2 text-xs text-zinc-600">
          {onVisibleColumnsChange && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsColumnsOpen((v) => !v)}
                className="flex items-center gap-1 rounded border border-zinc-300 px-2 py-1 hover:bg-zinc-50"
              >
                <span>☷</span>
                <span>Columns</span>
              </button>

              {isColumnsOpen && (
                <div className="absolute right-0 z-10 mt-1 w-48 rounded-md border border-zinc-200 bg-white p-3 text-xs shadow-lg">
                  <div className="mb-2 text-[11px] font-medium text-zinc-500">
                    Show/Hide Columns
                  </div>
                  <div className="max-h-60 overflow-y-auto">
                    {columns.map((column) => (
                      <label
                        key={column.key}
                        className="flex items-center gap-2 px-2 py-1 hover:bg-zinc-50 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={internalVisibleColumns.has(column.key)}
                          onChange={() => toggleColumnVisibility(column.key)}
                          className="rounded border-zinc-300"
                        />
                        <span className="text-zinc-700">{column.label}</span>
                      </label>
                    ))}
                  </div>
                  <div className="mt-2 flex justify-end gap-2 border-t border-zinc-200 pt-2">
                    <button
                      type="button"
                      className="rounded border border-zinc-300 px-2 py-1"
                      onClick={() => {
                        const allKeys = new Set(columns.map((c) => c.key));
                        onVisibleColumnsChange(allKeys);
                      }}
                    >
                      Show All
                    </button>
                    <button
                      type="button"
                      className="rounded bg-zinc-900 px-2 py-1 text-white"
                      onClick={() => setIsColumnsOpen(false)}
                    >
                      Close
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsFilterOpen((v) => !v)}
              className="flex items-center gap-1 rounded border border-zinc-300 px-2 py-1 hover:bg-zinc-50"
            >
              <span>☰</span>
              <span>Filters</span>
            </button>

            {isFilterOpen && (
              <div className="absolute right-0 z-10 mt-1 w-64 rounded-md border border-zinc-200 bg-white p-3 text-xs shadow-lg">
                <div className="mb-2 text-[11px] font-medium text-zinc-500">
                  Where
                </div>
                <select
                  className="mb-2 w-full rounded border border-zinc-300 bg-white px-2 py-1 text-xs focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
                  value={filterColumnKey ?? ""}
                  onChange={(e) =>
                    setFilterColumnKey(e.target.value || null)
                  }
                >
                  <option value="">Attribute</option>
                  {visibleColumnsList.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Value"
                  value={filterValue}
                  onChange={(e) => setFilterValue(e.target.value)}
                  className="mb-2 w-full rounded border border-zinc-300 bg-white px-2 py-1 text-xs focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    className="rounded border border-zinc-300 px-2 py-1"
                    onClick={() => {
                      setFilterColumnKey(null);
                      setFilterValue("");
                    }}
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    className="rounded bg-zinc-900 px-2 py-1 text-white"
                    onClick={() => setIsFilterOpen(false)}
                  >
                    Apply
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleDownload}
            className="flex items-center gap-1 rounded border border-zinc-300 px-2 py-1 hover:bg-zinc-50"
          >
            <span>⬇</span>
            <span>Download</span>
          </button>
        </div>
      </div>

      <div className="overflow-auto rounded border border-zinc-200 bg-white">
          <table className="min-w-full border-collapse text-xs">
          <thead className="bg-zinc-50">
            <tr>
              {visibleColumnsList.map((column) => {
                const isSortable = column.sortable && onSortChange;
                const isActiveSort = sortColumnKey === column.key;
                const handleSort = () => {
                  if (!isSortable) return;
                  const nextDir =
                    isActiveSort && sortDirection === "desc" ? "asc" : "desc";
                  onSortChange(column.key, nextDir);
                };
                return (
                  <th
                    key={column.key}
                    className={`border-b border-zinc-200 px-2 py-2 text-left font-medium text-zinc-500 whitespace-nowrap ${
                      isSortable ? "cursor-pointer select-none hover:bg-zinc-100" : ""
                    }`}
                    onClick={isSortable ? handleSort : undefined}
                  >
                    <span className="inline-flex items-center gap-1">
                      {renderHeader?.({ column }) ?? column.label}
                      {isSortable && (
                        <span className="inline-flex flex-col text-zinc-400" aria-hidden>
                          <span
                            className={`-mb-0.5 leading-none ${
                              isActiveSort && sortDirection === "asc"
                                ? "text-zinc-900"
                                : ""
                            }`}
                            title={sortDirection === "asc" ? "Oldest first (click for newest)" : "Newest first (click for oldest)"}
                          >
                            ▲
                          </span>
                          <span
                            className={`-mt-0.5 leading-none ${
                              isActiveSort && sortDirection === "desc"
                                ? "text-zinc-900"
                                : ""
                            }`}
                            title={sortDirection === "desc" ? "Newest first (click for oldest)" : "Oldest first (click for newest)"}
                          >
                            ▼
                          </span>
                        </span>
                      )}
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {pageRows.map((row, index) => (
              <tr
                key={(currentPage - 1) * pageSize + index}
                className={`border-b border-zinc-200 ${
                  index % 2 === 0 ? "bg-white" : "bg-zinc-50"
                } ${onRowClick ? "cursor-pointer hover:bg-zinc-100" : "hover:bg-zinc-100"}`}
                onClick={() => onRowClick?.(row)}
              >
                {visibleColumnsList.map((column) => {
                  const content =
                    renderCell?.({
                      row,
                      column,
                      rowIndex: (currentPage - 1) * pageSize + index,
                    }) ??
                    String(row[column.key] ?? "")

                  return (
                    <td
                      key={column.key}
                      className="px-2 py-2 text-zinc-700 whitespace-normal break-words"
                      style={{ maxWidth: "300px" }}
                    >
                      {content}
                    </td>
                  );
                })}
              </tr>
            ))}

            {pageRows.length === 0 && (
              <tr>
                <td
                  className="px-2 py-6 text-center text-xs text-zinc-500"
                  colSpan={visibleColumnsList.length}
                >
                  No data found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-3 flex items-center justify-between text-xs text-zinc-600">
        <div>
          Showing{" "}
          {filteredRows.length === 0
            ? 0
            : (currentPage - 1) * pageSize + 1}{" "}
          -{" "}
          {Math.min(currentPage * pageSize, filteredRows.length)} of{" "}
          {filteredRows.length} rows
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="rounded border border-zinc-300 px-2 py-1 disabled:opacity-40"
            disabled={currentPage === 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Previous
          </button>
          <span>
            Page {currentPage} of {totalPages}
          </span>
          <button
            type="button"
            className="rounded border border-zinc-300 px-2 py-1 disabled:opacity-40"
            disabled={currentPage === totalPages}
            onClick={() =>
              setPage((p) => Math.min(totalPages, p + 1))
            }
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}

