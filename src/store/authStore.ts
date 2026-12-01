import { create } from "zustand";
import { supabase } from "../lib/supabaseClient";
import type { Perfil } from "../types";

interface AuthState {
  userId: string | null;
  perfil: Perfil | null;
  cargando: boolean;
  inicializar: () => Promise<void>;
  cerrarSesion: () => Promise<void>;
  recargarPerfil: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  userId: null,
  perfil: null,
  cargando: true,

  inicializar: async () => {
    const { data } = await supabase.auth.getSession();
    const userId = data.session?.user.id ?? null;
    set({ userId });

    if (userId) {
      await get().recargarPerfil();
    }
    set({ cargando: false });

    supabase.auth.onAuthStateChange(async (_event, session) => {
      const nuevoUserId = session?.user.id ?? null;
      set({ userId: nuevoUserId });
      if (nuevoUserId) {
        await get().recargarPerfil();
      } else {
        set({ perfil: null });
      }
    });
  },

  recargarPerfil: async () => {
    const { userId } = get();
    if (!userId) return;
    const { data } = await supabase
      .from("perfiles")
      .select("*")
      .eq("id", userId)
      .single();
    set({ perfil: data as Perfil | null });
  },

  cerrarSesion: async () => {
    await supabase.auth.signOut();
    set({ userId: null, perfil: null });
  },
}));
