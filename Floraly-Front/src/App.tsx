import { Route, Routes } from "react-router-dom";

import { Contacto } from "@/components/layout/contacto";
import AdminLayout from "@/components/admin/admin-layout";
import Home from "@/pages/home";
import LoginPage from "@/pages/login";
import RegistroPage from "@/pages/registro";
import CartPage from "@/pages/carrito";
import ProductoPage from "@/pages/producto";
import CheckoutPage from "@/pages/checkout";
import PerfilPage from "@/pages/cliente/perfil";
import MisPedidosPage from "@/pages/cliente/mis-pedidos";
import DetallePedidoPage from "@/pages/cliente/detalle-pedido";
import RecuperarContrasenaPage from "@/pages/cliente/recuperar-contrasena";
import RestablecerContrasenaPage from "@/pages/cliente/restablecer-contrasena";
import AdminPage from "@/pages/admin/admin-page";
import AccesoDenegadoPage from "@/pages/admin/acceso-denegado";
import AdminPedidoDetallePage from "@/pages/admin/detalle-pedido";
import AdminVentasPage from "@/pages/admin/ventas";
import AdminStockPage from "@/pages/admin/stock";
import AdminProductosPage from "@/pages/admin/productos";
import AdminCategoriasPage from "@/pages/admin/categorias";
import AdminPedidosPage from "@/pages/admin/pedidos";
import AdminCalendarioPage from "@/pages/admin/calendario";
import AdminReportesPage from "@/pages/admin/reportes";
import AdminCajaPage from "@/pages/admin/caja";
import AdminProveedoresPage from "@/pages/admin/proveedores";
import AdminComprasPage from "@/pages/admin/compras";

export default function App() {
  return (
    <>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/registro" element={<RegistroPage />} />
        <Route path="/productos/:id" element={<ProductoPage />} />
        <Route path="/carrito" element={<CartPage />} />
        <Route path="/checkout" element={<CheckoutPage />} />
        <Route path="/perfil" element={<PerfilPage />} />
        <Route path="/mis-pedidos" element={<MisPedidosPage />} />
        <Route path="/mis-pedidos/:id" element={<DetallePedidoPage />} />
        <Route path="/recuperar-contrasena" element={<RecuperarContrasenaPage />} />
        <Route path="/restablecer-contrasena" element={<RestablecerContrasenaPage />} />

        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<AdminPage />} />
          <Route path="productos" element={<AdminProductosPage />} />
          <Route path="categorias" element={<AdminCategoriasPage />} />
          <Route path="pedidos" element={<AdminPedidosPage />} />
          <Route path="pedidos/:id" element={<AdminPedidoDetallePage />} />
          <Route path="calendario" element={<AdminCalendarioPage />} />
          <Route path="ventas" element={<AdminVentasPage />} />
          <Route path="reportes" element={<AdminReportesPage />} />
          <Route path="caja" element={<AdminCajaPage />} />
          <Route path="proveedores" element={<AdminProveedoresPage />} />
          <Route path="proveedores/compras" element={<AdminComprasPage />} />
          <Route path="stock" element={<AdminStockPage />} />
        </Route>

        <Route path="/acceso-denegado" element={<AccesoDenegadoPage />} />
        <Route
          path="*"
          element={<p className="p-8">Esta pantalla todavía está en construcción.</p>}
        />
      </Routes>
      <Contacto />
    </>
  );
}
