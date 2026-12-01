import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {androidBridge} from './utils/androidBridge';
import {AppErrorBoundary} from './components/common/AppErrorBoundary';
import {installGlobalErrorHandlers} from './utils/productionLogger';

androidBridge.initViewportMetrics();
installGlobalErrorHandlers();

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);
