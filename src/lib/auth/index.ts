import { compare } from 'bcryptjs';
import NextAuth from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import { getPrisma } from '@/lib/prisma';

const authSecret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
export const { handlers, auth, signIn, signOut } = NextAuth({
  ...(authSecret ? { secret: authSecret } : {}),
  trustHost: true,
  session: { strategy: 'jwt' },
  providers: [
    Credentials({
      name: 'credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' }
      },
      async authorize(credentials) {
        const email = typeof credentials?.email === 'string' ? credentials.email : null;
        const password = typeof credentials?.password === 'string' ? credentials.password : null;
        if (!email || !password) return null;

        const user = await getPrisma().orm.User.where({ email }).first();
        if (!user?.password) return null;
        const valid = await compare(password, user.password);
        if (!valid) return null;
        return { id: user.id, email: user.email, name: user.name, role: user.role };
      }
    })
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        const u = user as { id?: string; role?: string };
        if (u.id) token.id = u.id;
        if (u.role) token.role = u.role;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        const user = session.user;
        user.id = typeof token.id === 'string' ? token.id : session.user.id;
        user.role = typeof token.role === 'string' ? token.role : session.user.role;
        user.locale = 'en';
        try {
          const { getSessionOrganizations } = await import('@/lib/auth/organization');
          if (user.id) {
            const orgs = await getSessionOrganizations(user.id);
            user.organizations = orgs.organizations;
            user.activeOrgId = orgs.activeOrgId;
            user.activeOrgRole = orgs.activeOrgRole;
          } else {
            user.organizations = [];
            user.activeOrgId = null;
            user.activeOrgRole = null;
          }
        } catch {
          user.organizations = [];
          user.activeOrgId = null;
          user.activeOrgRole = null;
        }
      }
      return session;
    }
  },
  pages: { signIn: '/auth/sign-in' }
});
