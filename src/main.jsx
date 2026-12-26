import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './platform/theme.css';
import './platform/Login.css';
import './platform/Match.css';
import './platform/InviteFriendModal.css';
createRoot(document.getElementById('root')).render(<React.StrictMode><App /></React.StrictMode>);
