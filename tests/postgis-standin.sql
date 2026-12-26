-- Test only: just enough of PostGIS for Sanwaro's queries, for a computer whose Postgres can't
-- load the real one. Used by scripts/test.mjs when `create extension postgis` fails; GitHub's
-- checks always use real PostGIS.
create schema if not exists extensions;
set search_path = public, extensions;
create type extensions.geometry as (x float8, y float8);
create type extensions.geography as (x float8, y float8);
create function extensions.to_geog(g geometry) returns geography language sql immutable as 'select row(g.x, g.y)::extensions.geography';
create function extensions.to_geom(g geography) returns geometry language sql immutable as 'select row(g.x, g.y)::extensions.geometry';
create cast (geometry as geography) with function extensions.to_geog(geometry);
create cast (geography as geometry) with function extensions.to_geom(geography);
create function extensions.ST_MakePoint(lng float8, lat float8) returns geometry language sql immutable as 'select row(lng, lat)::extensions.geometry';
create function extensions.ST_SetSRID(g geometry, srid int) returns geometry language sql immutable as 'select g';
create function extensions.ST_X(g geometry) returns float8 language sql immutable as 'select g.x';
create function extensions.ST_Y(g geometry) returns float8 language sql immutable as 'select g.y';
create function extensions.ST_Distance(a geography, b geography) returns float8 language sql immutable as
  'select 12742017.6 * asin(sqrt(power(sind((b.y - a.y) / 2), 2) + cosd(a.y) * cosd(b.y) * power(sind((b.x - a.x) / 2), 2)))';
create function extensions.ST_DWithin(a geography, b geography, m float8) returns boolean language sql immutable as
  'select extensions.ST_Distance(a, b) <= m';
