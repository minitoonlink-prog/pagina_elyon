import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "../lib/supabaseClient";
import { Input } from "../components/ui/Input";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";

export default function Login() {
  const [modo, setModo] = useState<"login" | "registro">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [nombre, setNombre] = useState("");
  const [cargando, setCargando] = useState(false);
  const navigate = useNavigate();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setCargando(true);
    try {
      if (modo === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        toast.success("¡Bienvenido de nuevo!");
        navigate("/");
      } else {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { nombre } },
        });
        if (error) throw error;

        if (data.session) {
          const { error: errorSesion } = await supabase.auth.signOut();
          if (errorSesion) throw errorSesion;
          setModo("login");
          toast.success("Cuenta creada. Ahora inicia sesión con tu correo y contraseña.");
        } else {
          setModo("login");
          toast.success(
            "Cuenta creada. Revisa tu correo y confirma la dirección antes de iniciar sesión."
          );
        }
      }
    } catch (err: any) {
      toast.error(err.message || "Ocurrió un error");
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="max-w-sm mx-auto py-8">
      <Card className="p-6">
        <h1 className="text-xl font-bold text-vino mb-4 text-center">
          {modo === "login" ? "Iniciar sesión" : "Crear cuenta"}
        </h1>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          {modo === "registro" && (
            <Input
              placeholder="Nombre completo"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              required
            />
          )}
          <Input
            type="email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <Input
            type="password"
            placeholder="Contraseña"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={6}
          />
          <Button type="submit" disabled={cargando}>
            {cargando ? "Procesando..." : modo === "login" ? "Ingresar" : "Registrarme"}
          </Button>
        </form>

        <button
          onClick={() => setModo(modo === "login" ? "registro" : "login")}
          className="text-sm text-vino underline mt-4 block mx-auto"
        >
          {modo === "login" ? "¿No tienes cuenta? Regístrate" : "¿Ya tienes cuenta? Ingresa"}
        </button>
      </Card>
    </div>
  );
}
