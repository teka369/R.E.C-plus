"use client";
import React, { type ReactNode } from "react";

type Column<T> = {
  key: string;
  header: string;
  render?: (row: T) => ReactNode;
};

type Props<T> = {
  columns: Column<T>[];
  data: T[];
  isLoading?: boolean;
  emptyMessage?: string;
  onRowClick?: (row: T) => void;
};

function SkeletonRows({ cols }: { cols: number }) {
  return (
    <>
      {Array.from({ length: 5 }).map((_, i) => (
        <tr key={i}>
          {Array.from({ length: cols }).map((_, j) => (
            <td key={j} className="p-2">
              <div className="h-4 w-3/4 animate-pulse rounded bg-rec-bg-subtle" />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

export default function DataTable<T extends Record<string, unknown>>({
  columns,
  data,
  isLoading = false,
  emptyMessage = "Sin resultados",
  onRowClick,
}: Props<T>) {
  return (
    <div className="sec-table">
      <div className="grid gap-2 md:hidden">
        {isLoading ? (
          Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-20 animate-pulse rounded-lg bg-rec-bg-subtle" />
          ))
        ) : data.length === 0 ? (
          <p className="rounded-lg border border-rec-border-default bg-rec-bg-elevated p-4 text-center text-sm text-rec-text-muted">
            {emptyMessage}
          </p>
        ) : (
          data.map((row, idx) => (
            <article
              key={idx}
              className={`rounded-lg border border-rec-border-default bg-rec-bg-elevated p-3${onRowClick ? " cursor-pointer" : ""}`}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
            >
              {columns.map((col) => (
                <div key={col.key} className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-2 py-1 text-sm">
                  <span className="text-rec-text-muted">{col.header}</span>
                  <span className="min-w-0 break-words text-rec-text-primary">
                    {col.render ? col.render(row) : (row[col.key] as ReactNode) ?? ""}
                  </span>
                </div>
              ))}
            </article>
          ))
        )}
      </div>
      <div className="hidden overflow-x-auto md:block">
      <table className="min-w-full text-sm">
        <thead>
          <tr>
            {columns.map((col) => (
              <th key={col.key} className="p-2 text-left">
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {isLoading ? (
            <SkeletonRows cols={columns.length} />
          ) : data.length === 0 ? (
            <tr>
              <td className="p-3 text-center" colSpan={columns.length}>
                {emptyMessage}
              </td>
            </tr>
          ) : (
            data.map((row, idx) => (
              <tr
                key={idx}
                className={`border-t border-rec-border-default${onRowClick ? " cursor-pointer" : ""}`}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
              >
                {columns.map((col) => (
                  <td key={col.key} className="p-2">
                    {col.render
                      ? col.render(row)
                      : (row[col.key] as ReactNode) ?? ""}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
      </div>
    </div>
  );
}
