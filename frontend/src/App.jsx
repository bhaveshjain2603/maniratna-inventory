import React from "react";
import toast, { Toaster } from "react-hot-toast";
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";
import Layout from "./components/Layout";

// Pages
import LoginPage from "./pages/LoginPage";
import SignupPage from "./pages/SignupPage";
import VerifyOTPPage from "./pages/VerifyOTPPage";
import Setup2FAPage from "./pages/Setup2FAPage";
import DashboardPage from "./pages/DashboardPage";
import ProductsPage from "./pages/ProductsPage";
import EditProductPage from "./pages/EditProductPage";
import StockOutPage from "./pages/StockOutPage";
import ScannerPage from "./pages/ScannerPage";
import ReportsPage from "./pages/ReportsPage";
import TransactionsPage from "./pages/TransactionsPage";
import VoucherHistoryPage from "./pages/VoucherHistoryPage";
import VoucherCreatePage from "./pages/VoucherCreatePage";
import VoucherDetailPage from "./pages/VoucherDetailPage";
import FactoryVoucherHistoryPage from "./pages/FactoryVoucherHistoryPage";
import FactoryVoucherCreatePage from "./pages/FactoryVoucherCreatePage";
import FactoryVoucherDetailPage from "./pages/FactoryVoucherDetailPage";
import FactoryPurchaseCreatePage from "./pages/FactoryPurchaseCreatePage";
import FactoryPurchaseHistoryPage from "./pages/FactoryPurchaseHistoryPage";
import { StockAuditDashboard, StockAuditCreate, StockAuditDetail } from "./pages/StockAuditPages";
import { LedgerDashboard, LedgerStatement, LedgerEntryForm } from "./pages/LedgerPages";

function App() {
  return (
    <Router>
      <AuthProvider>
        <Toaster
          position="top-center"
          containerStyle={{
            zIndex: 9999999,
          }}
          reverseOrder={false}
          toastOptions={{
            duration: 3000,
            style: {
              background: "#1F1F1F",
              color: "#fff",
              border: "1px solid #D4AF37",
              borderRadius: "12px",
              padding: "14px 18px",
              fontSize: "14px",
              fontWeight: "500",
              boxShadow: "0 8px 20px rgba(0,0,0,0.25)",
            },
          }}
        />
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/verify-otp" element={<VerifyOTPPage />} />
          <Route path="/setup-2fa" element={<Setup2FAPage />} />

          <Route
            path="/"
            element={
              <ProtectedRoute>
                <Layout />
              </ProtectedRoute>
            }
          >
            <Route index element={<DashboardPage />} />
            <Route path="products" element={<ProductsPage />} />
            <Route path="products/add" element={<Navigate to="/products" replace />} />
            <Route path="products/:id/edit" element={<EditProductPage />} />
            <Route path="products/:id/stock-out" element={<StockOutPage />} />
            <Route path="scanner" element={<ScannerPage />} />
            <Route path="transactions" element={<TransactionsPage />} />
            <Route path="vouchers" element={<VoucherHistoryPage />} />
            <Route path="vouchers/new" element={<VoucherCreatePage />} />
            <Route path="vouchers/:id/edit" element={<VoucherCreatePage />} />
            <Route path="vouchers/:id" element={<VoucherDetailPage />} />
            <Route path="factory" element={<Navigate to="/factory/returns" replace />} />
            <Route path="factory/returns" element={<FactoryVoucherHistoryPage />} />
            <Route path="factory/returns/new" element={<FactoryVoucherCreatePage />} />
            <Route path="factory/returns/:id/edit" element={<FactoryVoucherCreatePage />} />
            <Route path="factory/returns/:id" element={<FactoryVoucherDetailPage />} />
            <Route path="factory/purchases" element={<FactoryPurchaseHistoryPage />} />
            <Route path="factory/purchases/new" element={<FactoryPurchaseCreatePage />} />
            <Route path="factory/purchases/:id/edit" element={<FactoryPurchaseCreatePage />} />
            <Route path="factory/purchases/:id" element={<FactoryVoucherDetailPage purchase />} />
            <Route path="factory/new" element={<FactoryVoucherCreatePage />} />
            <Route path="factory/:id/edit" element={<FactoryVoucherCreatePage />} />
            <Route path="factory/:id" element={<FactoryVoucherDetailPage />} />
            <Route path="stock-audits" element={<StockAuditDashboard />} />
            <Route path="stock-audits/history" element={<StockAuditDashboard history />} />
            <Route path="stock-audits/new" element={<StockAuditCreate />} />
            <Route path="stock-audits/:id" element={<StockAuditDetail />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="ledger" element={<LedgerDashboard />} />
            <Route path="ledger/customers" element={<LedgerStatement type="Customer" />} />
            <Route path="ledger/factories" element={<LedgerStatement type="Factory" />} />
            <Route path="ledger/opening" element={<LedgerEntryForm opening />} />
            <Route path="ledger/entries" element={<LedgerEntryForm />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </Router>
  );
}

export default App;
