-- Fix: is_admin() quedó sin search_path tras 20261130000001
-- (CREATE OR REPLACE FUNCTION resetea proconfig cuando no se especifica
-- SET). Sin él, el lint 0011_function_search_path_mutable la vuelve a
-- flaguear. Misma convención que 20261203000002: search_path = public.

alter function public.is_admin() set search_path = public;
