export const metadata = {
  title: 'AquaControl VSM | Sistema de Pagos de Agua',
  description: 'Control y gestion de pagos de agua potable residencial',
  icons: {
    icon: '/img/logo-aquacontrol.png',
    shortcut: '/img/logo-aquacontrol.png',
    apple: '/img/logo-aquacontrol.png',
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="es">
      <head>
        <link rel="icon" href="/img/logo-aquacontrol.png" type="image/png" />
        <link
          href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css"
          rel="stylesheet"
        />
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.min.css"
        />
      </head>
      <body className="bg-light">
        {children}
        <script
          src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"
          async
        ></script>
      </body>
    </html>
  );
}