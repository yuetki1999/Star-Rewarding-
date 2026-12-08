-- A separate December collection uses the existing server-authoritative purchase flow.
ALTER TABLE public.spark_outfits ADD COLUMN collection text;

INSERT INTO public.spark_outfits(id,zh,en,cost,sale_month,collection) VALUES
 ('ds-nezuko','竈門禰豆子','Nezuko Kamado',70,12,'demon-slayer'),
 ('ds-tanjiro','竈門炭治郎','Tanjiro Kamado',70,12,'demon-slayer'),
 ('ds-zenitsu','我妻善逸','Zenitsu Agatsuma',70,12,'demon-slayer'),
 ('ds-rengoku','煉獄杏壽郎','Kyojuro Rengoku',70,12,'demon-slayer'),
 ('ds-shinobu','胡蝶忍','Shinobu Kocho',70,12,'demon-slayer');
