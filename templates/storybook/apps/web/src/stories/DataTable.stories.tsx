import { useState } from 'react';
import type { Meta,StoryObj } from '@storybook/react-vite';
import { DataTable,type DataColumn,type TableSort } from '@full-saas/ui';

type Row={id:string;name:string;state:string};
type Sort='name';
const rows:Row[]=[{id:'1',name:'Зразок запису з довгою назвою',state:'Активний'},{id:'2',name:'Другий зразок',state:'Призупинений'}];
const columns:DataColumn<Row,Sort>[]=[
  {id:'name',label:'Назва запису',sort:'name',cell:row=>row.name},
  {id:'state',label:'Поточний стан',cell:row=>row.state},
];
const key=(row:Row)=>row.id;
function TableDemo(){
  const [sort,setSort]=useState<TableSort<Sort>>({key:'name',direction:'asc'});
  function changeSort(key:Sort){setSort(current=>({key,direction:current.direction==='asc'?'desc':'asc'}))}
  const ordered=[...rows].sort((a,b)=>a.name.localeCompare(b.name,'uk')*(sort.direction==='asc'?1:-1));
  return <div className="w-[min(32rem,100%)] min-w-0"><DataTable caption="Приклад таблиці" rows={ordered} columns={columns} rowKey={key} sort={sort} onSort={changeSort}/></div>;
}
const meta={title:'UI/DataTable',component:TableDemo} satisfies Meta<typeof TableDemo>;
export default meta;
type Story=StoryObj<typeof meta>;
export const Directory:Story={};
