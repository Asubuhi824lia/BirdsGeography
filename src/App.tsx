import { BrowserRouter, Route, Routes } from 'react-router'
import AtlasPage from './pages/AtlasPage'
import BirdEditPage from './pages/BirdEditPage'
import BirdListPage from './pages/BirdListPage'
import BirdViewPage from './pages/BirdViewPage'
import SetEditPage from './pages/SetEditPage'
import SetMatchPage from './pages/SetMatchPage'
import SetViewPage from './pages/SetViewPage'
import SetsPage from './pages/SetsPage'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<SetsPage />} />
        <Route path="/atlas" element={<AtlasPage />} />
        <Route path="/sets/new" element={<SetEditPage />} />
        <Route path="/sets/:id" element={<SetViewPage />} />
        <Route path="/sets/:id/edit" element={<SetEditPage />} />
        <Route path="/sets/:id/match" element={<SetMatchPage />} />
        <Route path="/birds" element={<BirdListPage />} />
        <Route path="/birds/new" element={<BirdEditPage />} />
        <Route path="/birds/:id" element={<BirdViewPage />} />
        <Route path="/birds/:id/edit" element={<BirdEditPage />} />
      </Routes>
    </BrowserRouter>
  )
}
