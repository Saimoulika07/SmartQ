import { AuthProvider, SocketProvider } from './context/index.js';
import { AppRoutes } from './routes/index.js';

export default function App() {
  return (
    <AuthProvider>
      <SocketProvider>
        <AppRoutes />
      </SocketProvider>
    </AuthProvider>
  );
}
