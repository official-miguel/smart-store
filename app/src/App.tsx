import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { AnalysisScreen } from './screens/AnalysisScreen'
import { AuthScreen } from './screens/AuthScreen'
import { DayScreen } from './screens/DayScreen'
import { MoreScreen } from './screens/MoreScreen'
import { SetupScreen } from './screens/SetupScreen'
import { TodayScreen } from './screens/TodayScreen'
import { WorkersScreen } from './screens/WorkersScreen'
import { useSession } from './session'

export function App() {
  const { loading, session, store, isOwner } = useSession()
  if (loading) return <div className="app"><div className="gate-body gate-center"><span className="spinner spinner-big" /></div></div>
  if (!session) return <AuthScreen />
  if (!store) return <SetupScreen />
  return (
    <BrowserRouter>
      <Routes>
        <Route path="days/:date" element={<DayScreen />} />
        <Route element={<Layout />}>
          <Route index element={<TodayScreen />} />
          {isOwner && <Route path="analysis" element={<AnalysisScreen />} />}
          {isOwner && <Route path="workers" element={<WorkersScreen />} />}
          <Route path="more" element={<MoreScreen />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
