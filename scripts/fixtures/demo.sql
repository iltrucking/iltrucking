-- Local practice only. Deliberately excluded from the Neon migration script.
insert into ita_qbo_catalog(realm) values('practice');
insert into ita_qbo_items(id,name,income_id,income_name) values
 ('101','Conference admission','41','Registration revenue'),('102','Gold sponsorship','42','Sponsorship revenue'),
 ('103','Exhibit space','43','Exhibitor revenue'),('104','Table of eight','41','Registration revenue');
insert into ita_qbo_customers(id,name,city,region) values
 ('701','Triple G Enterprises Inc.','Joliet','IL'),('702','Prairie Fleet LLC','Springfield','IL'),
 ('703','Lake Freight Co.','Peoria','IL'),('704','Riverbend Transit','Quincy','IL');
insert into ita_companies(name,city,region,customer_id,member_status,listed,updated_by)
 select name,city,region,id,case id when '701' then 'active' when '703' then 'lapsed' else 'prospect' end,true,'demo'
 from ita_qbo_customers;
insert into ita_companies(name,city,region,listed,updated_by) values
 ('Triple G Logistics','Chicago','IL',true,'demo'),('Unlisted Trucking','Moline','IL',false,'demo');
update ita_companies set usdot='1234567',email='office@tripleg.example' where customer_id='701';
insert into ita_company_aliases(company_id,name,created_by) select id,'Triple G','demo' from ita_companies where customer_id='701';
insert into ita_events(slug,title,status,description,start_date,end_date,venue,city,seat_limit)
 values ('practice','ITA Fleet Conference','published','Practice registration for members and guests. All names, fees and transactions in this demonstration are fictional.',
 current_date+80,current_date+80,'Convention Center','Springfield, IL',350),
 ('workshop','Fleet Safety Workshop','published','A fictional event for testing registration.',current_date+40,current_date+40,'ITA offices','Joliet, IL',60);
insert into ita_event_offers(event_id,name,kind,seats_per_unit,price_cents,unit_limit,item_id,updated_by)
 select e.id, t.name,t.kind,t.seats,t.price,t.units,t.item,'demo' from ita_events e
 cross join (values ('Conference admission','attendee',1,15000,150,'101'),('Gold sponsorship','sponsorship',2,100000,10,'102'),
 ('Exhibit booth','exhibitor',0,40000,20,'103'),('Table of eight','table or team',8,120000,15,'104')) t(name,kind,seats,price,units,item)
 where e.slug='practice';
update ita_event_offers set description='Logo placement on the event website and recognition during opening remarks.'
 where kind='sponsorship' and event_id=(select id from ita_events where slug='practice');
insert into ita_event_offers(event_id,name,kind,seats_per_unit,price_cents,updated_by)
 select id,'Workshop admission','attendee',1,0,'demo' from ita_events where slug='workshop';
do $$
declare r record; oid uuid; cid uuid;
begin
 for r in select * from (values
   ('practice','Prairie Fleet LLC','Springfield','Riley Green','7011','702','102',1),
   ('workshop','Prairie Fleet LLC','Springfield','Riley Green','7011','702',null,2),
   ('practice','Lake Freight Co.','Peoria','Avery Chen','7012','703','103',2),
   ('practice','Riverbend Transit','Quincy','Jamie White','7013','704','101',2),
   ('practice','Tripple G Enterprises','Joliet','Jordan Reed','7014',null,'101',1),
   ('practice','Fox Valley Transport','Aurora','Jess Taylor','7015',null,'103',1)
 ) t(slug,name,city,buyer,mail,customer,item,units) loop
   select reference into oid from ita_checkout(r.slug,gen_random_uuid(),jsonb_build_object(
     'company_name',r.name,'city',r.city,'region','IL','phone','','purchaser_name',r.buyer,
     'purchaser_email',r.mail||'@example.org','billing_email',r.mail||'@example.org',
     'attendees','[]'::jsonb,'lines',jsonb_build_array(jsonb_build_object('id',
       (select o.id from ita_event_offers o join ita_events e on e.id=o.event_id where e.slug=r.slug and o.item_id is not distinct from r.item),
       'units',r.units,'revision',1))),true);
   if r.customer is not null then
     select id into cid from ita_companies where customer_id=r.customer;
     perform ita_review_order(oid,'link',cid,'demo',true);
   end if;
 end loop;
end $$;
