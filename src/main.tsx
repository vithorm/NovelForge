import { createRoot } from 'react-dom/client';
import { installOfflineApiBridgeIfNeeded } from './platform/localApiBridge';
import App from './App.tsx';
import './index.css';

// On Android Capacitor, route all /api/* calls to the 100% offline local SQLite engine (zero Express server)
installOfflineApiBridgeIfNeeded();

createRoot(document.getElementById('root')!).render(<App />);

