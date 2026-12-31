import { useRef,useState } from 'react';
import type { Meta,StoryObj } from '@storybook/react-vite';
import { Button,ConfirmDialog,Notice } from '@full-saas/ui';

function ConfirmationDemo(){
  const [open,setOpen]=useState(false),[confirmed,setConfirmed]=useState(false);
  const trigger=useRef<HTMLButtonElement>(null);
  function show(){setConfirmed(false);setOpen(true)}
  function dismiss(){setOpen(false)}
  function confirm(){setConfirmed(true);setOpen(false)}
  return <div className="max-w-md">
    <Button ref={trigger} onClick={show}>Open confirmation</Button>
    {confirmed&&<Notice>Example confirmed.</Notice>}
    <ConfirmDialog open={open} title="Confirm example" description="This is a catalog-only example."
      closeLabel="Close dialog" confirmLabel="Confirm" cancelLabel="Cancel" onDismiss={dismiss} onConfirm={confirm} returnFocus={trigger}/>
  </div>;
}
const meta={title:'UI/Dialog',component:ConfirmationDemo} satisfies Meta<typeof ConfirmationDemo>;
export default meta;
type Story=StoryObj<typeof meta>;
export const Confirmation:Story={};
