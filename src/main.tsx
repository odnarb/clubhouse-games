import React from 'react'
import ReactDOM from 'react-dom/client'
import { Capacitor } from '@capacitor/core'
import ClubHouse from './ClubHouse'
import './index.css'

const UpdateNotice = React.lazy(() => import('./mvp/ClubhouseUpdateNotice'))
if (Capacitor.getPlatform() === 'android') document.documentElement.dataset.androidApp = 'true'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ClubHouse />
    {Capacitor.getPlatform() === 'android' && import.meta.env.VITE_LOCAL_NATIVE === 'true' &&
      <React.Suspense fallback={null}><UpdateNotice /></React.Suspense>}
  </React.StrictMode>,
)
