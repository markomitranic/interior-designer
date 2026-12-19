import * as THREE from 'three'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import './app.css'

globalThis.__three = THREE

createRoot(document.getElementById('root')!).render(<App />)
