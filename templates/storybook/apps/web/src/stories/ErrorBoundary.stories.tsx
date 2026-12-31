import { useState } from 'react';
import type { Meta,StoryObj } from '@storybook/react-vite';
import { Button,ErrorBoundary,ProblemState } from '@full-saas/ui';

function Example(){
  const [broken,setBroken]=useState(false);
  if(broken)throw Error('catalog synthetic fault');
  function fail(){setBroken(true)}
  return <Button onClick={fail}>Trigger example error</Button>;
}
function ExampleBoundary(){
  return <ErrorBoundary fallback={<ProblemState code={500} title="Something went wrong" description="The catalog example stopped safely."/>}><Example/></ErrorBoundary>;
}
const meta={title:'UI/ErrorBoundary',component:ExampleBoundary} satisfies Meta<typeof ExampleBoundary>;
export default meta;
type Story=StoryObj<typeof meta>;
export const Fallback:Story={};
