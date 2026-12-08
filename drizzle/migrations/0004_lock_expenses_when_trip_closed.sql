CREATE OR REPLACE FUNCTION public.guard_closed_trip_expense()
RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $$
DECLARE tid uuid;
BEGIN
  tid := CASE WHEN TG_OP = 'DELETE' THEN OLD.trip_id ELSE NEW.trip_id END;
  IF EXISTS (SELECT 1 FROM public.trips WHERE id = tid AND status = 'closed') THEN
    RAISE EXCEPTION 'This trip is closed. Reopen it to change expenses.';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;
DROP TRIGGER IF EXISTS expenses_closed_trip_guard ON public.expenses;
CREATE TRIGGER expenses_closed_trip_guard BEFORE INSERT OR UPDATE OR DELETE ON public.expenses
FOR EACH ROW EXECUTE FUNCTION public.guard_closed_trip_expense();