import { createRoot } from 'react-dom/client';
import '@fontsource/bowlby-one/400.css';
import '@fontsource/patrick-hand/400.css';
import '@fontsource/karla/500.css';
import '@fontsource/karla/700.css';
import './styles.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(<App />);
