import { Component } from 'react';
import CrashScreen from './CrashScreen';
import { crashRef, crashSummary } from '../lib/crashScreen.js';
import { captureCrash } from '../lib/monitoring.js';

/**
 * آخر خط دفاع في الواجهة: أي خطأ في الرندر بيتحوّل لشاشة مفهومة بدل صفحة بيضا.
 *
 * رياكت بيمسك الأخطاء اللي بتحصل جوه الرندر ودورة الحياة بس؛ أخطاء الـevent
 * handlers ووعود الـasync بتتبعت للرصد من مكانها عادي.
 */
export default class ErrorBoundary extends Component {
  state = { failed: false, reference: '' };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error, info) {
    // المرجع بيتولّد هنا (مش في الرندر) عشان ما يتغيرش مع كل محاولة رسم.
    const reference = crashRef();
    this.setState({ reference });
    console.error('ui.crash', reference, crashSummary(error), info?.componentStack ?? '');
    captureCrash(error, reference, info);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <CrashScreen
        reference={this.state.reference}
        onReload={() => window.location.reload()}
      />
    );
  }
}
