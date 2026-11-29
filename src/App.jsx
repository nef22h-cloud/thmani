import { Route, Routes } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import Home from './pages/Home.jsx';
import AddMethod from './pages/AddMethod.jsx';
import WarrantyForm from './pages/WarrantyForm.jsx';
import WarrantyDetails from './pages/WarrantyDetails.jsx';
import Settings from './pages/Settings.jsx';
import ScanQR from './pages/ScanQR.jsx';
import ScanBarcode from './pages/ScanBarcode.jsx';
import ScanInvoice from './pages/ScanInvoice.jsx';
import Claims from './pages/Claims.jsx';
import ClaimForm from './pages/ClaimForm.jsx';
import Privacy from './pages/Privacy.jsx';
import Feedback from './pages/Feedback.jsx';
import Terms from './pages/Terms.jsx';
import Family from './pages/Family.jsx';
import NotFound from './pages/NotFound.jsx';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="add" element={<AddMethod />} />
        <Route path="add/manual" element={<WarrantyForm />} />
        <Route path="add/qr" element={<ScanQR />} />
        <Route path="add/barcode" element={<ScanBarcode />} />
        <Route path="add/ocr" element={<ScanInvoice />} />
        <Route path="w/:id" element={<WarrantyDetails />} />
        <Route path="w/:id/edit" element={<WarrantyForm />} />
        <Route path="w/:id/claims/new" element={<ClaimForm />} />
        <Route path="claims" element={<Claims />} />
        <Route path="claims/:cid" element={<ClaimForm />} />
        <Route path="family" element={<Family />} />
        <Route path="settings" element={<Settings />} />
        <Route path="privacy" element={<Privacy />} />
        <Route path="feedback" element={<Feedback />} />
        <Route path="terms" element={<Terms />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
