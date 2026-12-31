import { Component,type ReactNode } from 'react';

/** Render failures show a non-sensitive fallback; never expose exception details. */
export class ErrorBoundary extends Component<{children:ReactNode;fallback:ReactNode},{failed:boolean}>{
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true}}
  render(){return this.state.failed?this.props.fallback:this.props.children}
}
