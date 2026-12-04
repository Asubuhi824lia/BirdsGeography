import { BrowserRouter, Route, Routes } from 'react-router'
import AtlasPage from './pages/AtlasPage'
import BirdEditPage from './pages/BirdEditPage'
import BirdListPage from './pages/BirdListPage'
import BirdViewPage from './pages/BirdViewPage'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<AtlasPage />} />
        <Route path="/birds" element={<BirdListPage />} />
        <Route path="/birds/new" element={<BirdEditPage />} />
        <Route path="/birds/:id" element={<BirdViewPage />} />
        <Route path="/birds/:id/edit" element={<BirdEditPage />} />
      </Routes>
    </BrowserRouter>
  )
}
