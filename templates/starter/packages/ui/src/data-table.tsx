import type { ReactNode } from 'react';
import { Button } from './button';

export type DataColumn<Row,Sort extends string>={id:string;label:string;cell:(row:Row)=>ReactNode;sort?:Sort};
export type TableSort<Sort extends string>={key:Sort;direction:'asc'|'desc'};
type DataTableProps<Row,Sort extends string>={
  caption:string;rows:readonly Row[];columns:readonly DataColumn<Row,Sort>[];rowKey:(row:Row)=>string;
  sort:TableSort<Sort>;onSort:(sort:Sort)=>void;
};
function ColumnHeader<Row,Sort extends string>({column,sort,onSort}:{column:DataColumn<Row,Sort>;sort:TableSort<Sort>;onSort:(sort:Sort)=>void}){
  const active=column.sort===sort.key;
  const direction=active?(sort.direction==='asc'?'ascending':'descending'):undefined;
  const indicator=active?(sort.direction==='asc'?'↑':'↓'):'↕';
  function select(){if(column.sort)onSort(column.sort)}
  return <th scope="col" aria-sort={direction} className="border-b border-line px-3 py-3 text-start align-top">
    {column.sort?<Button variant="secondary" className="max-w-full break-words text-start" onClick={select}>{column.label}<span aria-hidden="true">{indicator}</span></Button>:<span className="font-semibold">{column.label}</span>}
  </th>;
}
function DataRow<Row,Sort extends string>({row,columns}:{row:Row;columns:readonly DataColumn<Row,Sort>[]}){
  return <tr className="border-b border-line last:border-b-0">
    {columns.map(column=><td key={column.id} className="min-w-0 px-3 py-3 align-top">{column.cell(row)}</td>)}
  </tr>;
}
/** Keep native table semantics. Overflow is contained in a keyboard-focusable region. */
export function DataTable<Row,Sort extends string>({caption,rows,columns,rowKey,sort,onSort}:DataTableProps<Row,Sort>){
  return <div role="region" aria-label={caption} tabIndex={0} className="min-w-0 w-full max-w-full overflow-x-auto rounded-panel border border-line focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">
    <table className="w-full border-collapse text-sm">
      <caption className="sr-only">{caption}</caption>
      <thead><tr>{columns.map(column=><ColumnHeader key={column.id} column={column} sort={sort} onSort={onSort}/>)}</tr></thead>
      <tbody>{rows.map(row=><DataRow key={rowKey(row)} row={row} columns={columns}/>)}</tbody>
    </table>
  </div>;
}
type PaginationProps={label:string;pageLabel:string;firstLabel:string;previousLabel:string;nextLabel:string;canPrevious:boolean;canNext:boolean;onFirst:()=>void;onPrevious:()=>void;onNext:()=>void};
export function DataPagination({label,pageLabel,firstLabel,previousLabel,nextLabel,canPrevious,canNext,onFirst,onPrevious,onNext}:PaginationProps){
  return <nav aria-label={label} className="flex min-w-0 flex-wrap items-center gap-2">
    <span aria-live="polite" className="text-sm text-subtle">{pageLabel}</span>
    <Button variant="secondary" disabled={!canPrevious} onClick={onFirst}>{firstLabel}</Button>
    <Button variant="secondary" disabled={!canPrevious} onClick={onPrevious}>{previousLabel}</Button>
    <Button variant="secondary" disabled={!canNext} onClick={onNext}>{nextLabel}</Button>
  </nav>;
}
