import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const cloudEnabled = Boolean(url && key);
export const supabase: SupabaseClient | null = cloudEnabled ? createClient(url!, key!, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } }) : null;
export type CloudSolution = { task: number; hash: string; name: string; device: string };
export type CloudExam = { id: string; date: string; score: number; comment: string };

export async function register(email: string, password: string) {
  if (!supabase) throw new Error('Облако не настроено. Заполни VITE_SUPABASE_URL и VITE_SUPABASE_ANON_KEY.');
  if (!email.includes('@') || password.length < 8) throw new Error('Укажи корректный email и пароль не короче 8 символов.');
  return supabase.auth.signUp({ email: email.trim().toLowerCase(), password });
}
export async function login(email: string, password: string) {
  if (!supabase) throw new Error('Облако не настроено.');
  return supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
}
export async function logout() { if (supabase) await supabase.auth.signOut(); }
export async function currentEmail() {
  if (!supabase) return '';
  const { data, error } = await supabase.auth.getUser();
  if (error) return '';
  return data.user?.email ?? '';
}
export async function uploadSolutions(solutions: CloudSolution[]) {
  if (!supabase || !solutions.length) return;
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError) throw authError;
  if (!user) return;
  const { error } = await supabase.from('solutions').upsert(solutions.map(s => ({ user_id:user.id, ...s })), { onConflict:'user_id,task,hash', ignoreDuplicates:true });
  if (error) throw error;
}
export async function fetchSolutions() {
  if (!supabase) return [] as Array<{task:number;hash:string;name:string;device:string}>;
  const { data, error } = await supabase.from('solutions').select('task,hash,name,device');
  if (error) throw error;
  return (data ?? []) as Array<{task:number;hash:string;name:string;device:string}>;
}
export async function upsertExams(exams: CloudExam[]) {
  if (!supabase || !exams.length) return;
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError) throw authError;
  if (!user) return;
  const { error } = await supabase.from('exam_results').upsert(exams.map(e => ({ user_id:user.id, ...e })), { onConflict:'user_id,id' });
  if (error) throw error;
}
export async function fetchExams() {
  if (!supabase) return [] as CloudExam[];
  const { data, error } = await supabase.from('exam_results').select('id,date,score,comment').order('date');
  if (error) throw error;
  return (data ?? []) as CloudExam[];
}
export async function upsertManualCounts(counts: number[]) {
  if (!supabase) return;
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError) throw authError;
  if (!user) return;
  const { error } = await supabase.from('manual_progress').upsert({ user_id:user.id, counts, updated_at:new Date().toISOString() }, { onConflict:'user_id' });
  if (error) throw error;
}
export async function fetchManualCounts() {
  if (!supabase) return null;
  const { data, error } = await supabase.from('manual_progress').select('counts').maybeSingle();
  if (error) throw error;
  return Array.isArray(data?.counts) ? data.counts as number[] : null;
}
