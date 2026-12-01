# Charcutería ELIÓN — Tienda en línea

Aplicación completa: React + TypeScript + Tailwind + Zustand + Supabase.

## 1. Requisitos previos

- Node.js 18 o superior instalado.
- Ya debes tener la base de datos de Supabase creada (el script SQL que
  te dieron antes, `01_schema_elion.sql`, ya ejecutado en tu proyecto).

## 2. Configurar variables de entorno

Copia `.env.example` a `.env` y completa con los datos de tu proyecto
de Supabase (Project Settings > API):

```
cp .env.example .env
```

```
VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
VITE_SUPABASE_ANON_KEY=tu-anon-key-aqui
```

## 3. Instalar dependencias

```
npm install
```

## 4. Correr en desarrollo

```
npm run dev
```

Abre el link que te muestra la terminal (normalmente http://localhost:5173).

## 5. Iniciar sesión como administrador

Usa el email y contraseña del usuario que creaste en
**Authentication > Users** de Supabase (el que luego ascendiste a
`rol = 'admin'` en la tabla `perfiles`). Al iniciar sesión, verás el
enlace "Admin" en la barra de navegación.

## Estructura del proyecto

```
src/
  components/       -> Layout, ProductCard, componentes UI (Button, Card, Input)
  lib/               -> cliente de Supabase, utilidades de formato
  pages/             -> páginas de cliente (Home, Cart, Checkout, etc.)
  pages/admin/       -> panel de administración
  store/             -> Zustand: authStore (sesión/perfil), cartStore (carrito)
  types/             -> tipos TypeScript que reflejan las tablas de Supabase
```

## Notas importantes

- El carrito vive en memoria (Zustand) y se vacía al cerrar la pestaña;
  no se persiste en el navegador todavía.
- El tipo de cliente (minorista/mayorista) se lee del perfil del usuario
  logueado; si no hay sesión, se asume minorista.
- El descuento de stock y el historial de estados ocurren automáticamente
  en Supabase vía triggers (no en este código de frontend) — revisa el
  script SQL si necesitas ajustar esa lógica.
