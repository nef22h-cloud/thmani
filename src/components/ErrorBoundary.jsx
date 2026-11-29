import { Component } from 'react';
import { reportError } from '../services/errorReport.js';

/** لو صار خطأ في عرض صفحة: نسجّله ونعرض رسالة بدل شاشة بيضاء */
export default class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error, info) {
    reportError(Object.assign(error ?? {}, { stack: `${error?.stack ?? ''}\n${info?.componentStack ?? ''}` }), 'render');
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-5xl">😕</p>
        <h1 className="text-xl font-bold">صار خطأ غير متوقع</h1>
        <p className="text-slate-600 dark:text-slate-300">بياناتك سليمة. سجّلنا الخطأ عشان نصلحه.</p>
        <button className="btn-primary" onClick={() => location.assign(import.meta.env.BASE_URL)}>
          ارجع للرئيسية
        </button>
      </div>
    );
  }
}
