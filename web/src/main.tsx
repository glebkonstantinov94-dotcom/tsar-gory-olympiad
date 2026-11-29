import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './styles/base.css'

if (window.location.search.includes('static')) document.documentElement.classList.add('static')

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
