-- Phòng đang chơi: gom hạt giống, luật, người chơi và nước đi vào game.record.
update rooms set data = jsonb_set(data, '{game}', jsonb_build_object(
  'id', data #> '{game,id}',
  'state', data #> '{game,state}',
  'record', jsonb_build_object(
    'seed', data #> '{game,seed}',
    'rules', data -> 'rules',
    'players', (select jsonb_agg(jsonb_build_object('id', s -> 'id', 'name', s -> 'name', 'bot', s -> 'bot') order by i)
                  from jsonb_array_elements(data -> 'seats') with ordinality as t(s, i)),
    'log', data #> '{game,log}')))
where jsonb_typeof(data #> '{game,seed}') = 'array';
