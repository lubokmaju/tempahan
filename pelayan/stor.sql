-- resit: peribadi (dibuka guna pautan sementara oleh admin). umum: gambar depan dan QR bayaran sahaja.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('resit', 'resit', false, 6000000, '{image/jpeg,image/png,image/webp,application/pdf}'),
  ('umum', 'umum', true, 2000000, '{image/jpeg,image/png,image/webp}');
