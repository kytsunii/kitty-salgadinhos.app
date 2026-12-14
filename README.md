# KITTY SALGADINHOS — Sistema de Gestão (MVP v1.1)

Sistema web responsivo (PWA) para operação diária da **KITTY SALGADINHOS** em 2 a 3 celulares simultaneamente, projetado para rodar **100% gratuitamente** na **Vercel (Hobby Free)** + **Supabase (Free Tier)**.

## Configuração Rápida

1. Crie um projeto gratuito no [Supabase](https://supabase.com) e execute `supabase/schema.sql` no **SQL Editor**.
2. Desative **Allow new users to sign up** em **Authentication → Providers → Email** e crie os usuários da equipe manualmente.
3. Copie `.env.example` para `.env.local` e preencha `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
4. Rode localmente:
   ```bash
   npm install
   npm run dev
   ```
5. Suba para o GitHub e importe na Vercel adicionando as mesmas 2 variáveis de ambiente. O arquivo `vercel.json` já configura o cron diário gratuito em `/api/health` para impedir que o banco Supabase Free pause por inatividade.
