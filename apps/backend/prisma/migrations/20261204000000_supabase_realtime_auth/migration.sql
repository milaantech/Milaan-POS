CREATE OR REPLACE FUNCTION public.can_receive_pos_realtime_topic(topic text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.users AS u
    JOIN public.branches AS b
      ON b.id = substring(topic FROM 8)
    WHERE left(topic, 7) = 'branch:'
      AND u."authUserId" = auth.uid()::text
      AND u."isActive" = true
      AND b."restaurantId" = u."restaurantId"
  )
  OR EXISTS (
    SELECT 1
    FROM public.users AS u
    WHERE left(topic, 5) = 'user:'
      AND u.id = substring(topic FROM 6)
      AND u."authUserId" = auth.uid()::text
      AND u."isActive" = true
  );
$function$;

REVOKE ALL ON FUNCTION public.can_receive_pos_realtime_topic(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_receive_pos_realtime_topic(text) TO authenticated;

DROP POLICY IF EXISTS "POS users can receive authorized broadcasts"
  ON realtime.messages;

CREATE POLICY "POS users can receive authorized broadcasts"
  ON realtime.messages
  FOR SELECT
  TO authenticated
  USING (
    extension = 'broadcast'
    AND public.can_receive_pos_realtime_topic((SELECT realtime.topic()))
  );
