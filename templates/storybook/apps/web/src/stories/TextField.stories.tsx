import type { Meta,StoryObj } from '@storybook/react-vite';
import { TextField } from '@full-saas/ui';

const meta={
  title:'UI/TextField',component:TextField,
  args:{id:'catalog-name',label:'Назва облікового запису користувача',required:true,hint:'Введіть відображуване ім’я.'},
} satisfies Meta<typeof TextField>;
export default meta;
type Story=StoryObj<typeof meta>;
export const Default:Story={};
export const Invalid:Story={args:{error:'Перевірте значення.',defaultValue:' '},globals:{theme:'dark'}};
