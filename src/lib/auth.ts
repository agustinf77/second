import type { NextAuthOptions } from 'next-auth';
import GoogleProvider from 'next-auth/providers/google';

// Single-user auth: solo el email de AUTHORIZED_EMAIL puede iniciar sesión.
export const authOptions: NextAuthOptions = {
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID ?? '',
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? '',
    }),
  ],
  callbacks: {
    async signIn({ user }) {
      const authorized = process.env.AUTHORIZED_EMAIL;
      return !!authorized && user.email?.toLowerCase() === authorized.toLowerCase();
    },
  },
};
