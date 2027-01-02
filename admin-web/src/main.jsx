import { createRoot } from 'react-dom/client';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import './admin.css';
import App, { Try } from './App.jsx';
import { connect } from './backend.js';

const root = createRoot(document.getElementById('root'));
connect().then((be) => root.render(be && be.sample ? <Try be={be} /> : be ? <App be={be} /> : <p style={{ padding: 24 }}>접속 설정이 없습니다. README를 확인해 주세요.</p>));
