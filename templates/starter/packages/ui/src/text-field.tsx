import type { ComponentProps } from 'react';

type TextFieldProps=ComponentProps<'input'>&{id:string;label:string;hint?:string;error?:string};
/** Native input, unique caller-owned ID, and associated help/validation. */
export function TextField({id,label,hint,error,className='', 'aria-describedby':describedBy,'aria-invalid':invalid,...props}:TextFieldProps){
  const hintId=id+'-hint',errorId=id+'-error';
  const description=[describedBy,hint?hintId:null,error?errorId:null].filter(Boolean).join(' ')||undefined;
  const classes='mt-1 w-full min-w-0 rounded-control border bg-canvas px-3 py-2.5 text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action disabled:opacity-60 '+(error?'border-negative ':'border-line ')+className;
  return <div className="min-w-0">
    <label htmlFor={id} className="block break-words text-sm font-semibold">{label}</label>
    <input {...props} id={id} className={classes} aria-describedby={description} aria-invalid={error?true:invalid}/>
    {hint&&<p id={hintId} className="mt-1 break-words text-sm text-subtle">{hint}</p>}
    {error&&<p role="alert" id={errorId} className="mt-1 break-words text-sm text-negative">{error}</p>}
  </div>;
}
