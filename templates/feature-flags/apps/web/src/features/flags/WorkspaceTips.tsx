import { Card } from '@full-saas/ui';
import type { Messages } from '../preferences/messages';

export function WorkspaceTips({copy}:{copy:Messages}){
  return <Card>
    <h2 className="text-lg font-semibold">{copy.next}</h2>
    <ul className="mt-3 list-disc space-y-2 pl-5 text-subtle">
      <li>{copy.journey}</li>
      <li>{copy.reuse}</li>
      <li>{copy.quality}</li>
    </ul>
  </Card>;
}
