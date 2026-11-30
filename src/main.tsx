import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {androidBridge} from './utils/androidBridge';
import {AppErrorBoundary} from './components/common/AppErrorBoundary';

androidBridge.initViewportMetrics();

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);
