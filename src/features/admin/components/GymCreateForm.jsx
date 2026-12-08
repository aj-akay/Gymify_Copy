import { useEffect, useState } from 'react';
import { Camera, Check, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { memberRequest } from '../../../services/memberApi';
import { supabase } from '../../../lib/supabase';

const initialValues = {
  id: '', name: '', area: '', address: '', category: '', monthly: '', day: '',
  description: '', hours: '', contactUrl: '', equipment: '', amenities: '',
};

function slugify(value) {
  return value.toLocaleLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function splitList(value) {
  return value.split(',').map((item) => item.trim()).filter(Boolean);
}

export default function GymCreateForm() {
  const [values, setValues] = useState(initialValues);
  const [slugEdited, setSlugEdited] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [createdId, setCreatedId] = useState('');
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');
  const [imageError, setImageError] = useState('');

  useEffect(() => {
    if (!imageFile) { setImagePreview(''); return; }
    const preview = URL.createObjectURL(imageFile);
    setImagePreview(preview);
    return () => URL.revokeObjectURL(preview);
  }, [imageFile]);

  function update(name, value) {
    setValues((current) => ({
      ...current,
      [name]: value,
      ...(name === 'name' && !slugEdited ? { id: slugify(value) } : {}),
    }));
  }

  function chooseImage(event) {
    const file = event.target.files?.[0];
    setImageError('');
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setImageError('Choose a JPG, PNG, or WebP image.');
      event.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setImageError('Gym photos must be 5 MB or smaller.');
      event.target.value = '';
      return;
    }
    setImageFile(file);
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true); setError(''); setCreatedId('');
    let uploadedPath = '';
    try {
      if (!imageFile) throw new Error('Choose a gym photo before publishing the profile.');
      if (!supabase) throw new Error('Photo uploads are temporarily unavailable.');
      const extension = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[imageFile.type];
      uploadedPath = `gyms/${values.id}/${crypto.randomUUID()}.${extension}`;
      const bucket = supabase.storage.from('gym-images');
      const { error: uploadError } = await bucket.upload(uploadedPath, imageFile, {
        upsert: false, contentType: imageFile.type, cacheControl: '3600',
      });
      if (uploadError) throw new Error('We couldn’t upload the gym photo. Check your connection and try again.');
      const image = bucket.getPublicUrl(uploadedPath).data.publicUrl;
      const result = await memberRequest('/admin/gyms', { method: 'POST', body: {
        ...values,
        image,
        monthly: Number(values.monthly),
        day: Number(values.day),
        equipment: splitList(values.equipment),
        amenities: splitList(values.amenities),
      } });
      setCreatedId(result.id);
      setValues(initialValues);
      setSlugEdited(false);
      setImageFile(null);
      setImageError('');
      uploadedPath = '';
    } catch (requestError) {
      if (uploadedPath && supabase) await supabase.storage.from('gym-images').remove([uploadedPath]).catch(() => {});
      setError(requestError.message || 'Could not create this gym listing. Check the details and try again.');
    } finally {
      setBusy(false);
    }
  }

  return <section className="admin-gym-create" aria-labelledby="admin-gym-create-title">
    <div className="admin-section-heading"><div><h2 id="admin-gym-create-title">Create an approved gym profile</h2>
      <p>Enter the details from your Google Form. Creating the profile publishes it in gym discovery.</p></div></div>
    {createdId && <div className="form-success admin-gym-created" role="status"><Check size={18} aria-hidden="true" />
      <span>Gym profile created and published.</span><Link to={`/gyms/${createdId}`}>View listing</Link></div>}
    {error && <p className="form-error" role="alert">{error}</p>}
    <form className="form-panel stack-form admin-gym-form" onSubmit={submit} aria-busy={busy}>
      <div className="form-grid">
        <label>Gym name<input required maxLength={120} value={values.name} onChange={(event) => update('name', event.target.value)} /></label>
        <label>Listing ID<input required maxLength={120} pattern="[a-z0-9]+(-[a-z0-9]+)*" value={values.id}
          onChange={(event) => { setSlugEdited(true); update('id', event.target.value); }} aria-describedby="admin-gym-id-hint" />
          <small id="admin-gym-id-hint">Lowercase letters, numbers, and hyphens; used in the listing URL.</small></label>
        <label>Area or barangay<input required maxLength={120} value={values.area} onChange={(event) => update('area', event.target.value)} /></label>
        <label>Category<input required maxLength={80} placeholder="Strength training, boutique fitness…" value={values.category} onChange={(event) => update('category', event.target.value)} /></label>
      </div>
      <label>Street address<input required maxLength={250} value={values.address} onChange={(event) => update('address', event.target.value)} /></label>
      <div className="form-grid">
        <label>Monthly membership rate (₱)<input required type="number" min="0" max="1000000" step="1" value={values.monthly} onChange={(event) => update('monthly', event.target.value)} /></label>
        <label>Day pass rate (₱)<input required type="number" min="0" max="1000000" step="1" value={values.day} onChange={(event) => update('day', event.target.value)} /></label>
      </div>
      <label>Description<textarea rows={4} maxLength={4000} value={values.description} onChange={(event) => update('description', event.target.value)} /></label>
      <label>Opening hours<input maxLength={250} placeholder="e.g. Mon–Sat, 6:00 AM–10:00 PM" value={values.hours} onChange={(event) => update('hours', event.target.value)} /></label>
      <div className="admin-gym-photo-field">
        <span className="admin-gym-photo-label">Main gym photo</span>
        <div className="admin-gym-photo-picker">
          {imagePreview ? <img src={imagePreview} alt="Selected gym photo preview" /> : <span className="admin-gym-photo-placeholder"><Camera size={22} aria-hidden="true" /></span>}
          <div><label className="admin-gym-photo-button">{imageFile ? 'Choose a different photo' : 'Choose a photo'}<input required={!imageFile} type="file" accept="image/jpeg,image/png,image/webp" onChange={chooseImage} /></label>
            <small>JPG, PNG, or WebP · up to 5 MB. Spotter stores it securely and displays it on the public listing.</small></div>
        </div>
        {imageError && <p className="form-error" role="alert">{imageError}</p>}
      </div>
      <label>Contact or social page URL <span className="optional">(optional)</span><input type="url" pattern="https://.*" placeholder="https://…" value={values.contactUrl} onChange={(event) => update('contactUrl', event.target.value)} /></label>
      <label>Facilities or equipment <span className="optional">(comma-separated)</span><input placeholder="Free weights, squat racks, treadmills" value={values.equipment} onChange={(event) => update('equipment', event.target.value)} /></label>
      <label>Amenities <span className="optional">(comma-separated)</span><input placeholder="Showers, lockers, parking" value={values.amenities} onChange={(event) => update('amenities', event.target.value)} /></label>
      <button className="button admin-gym-submit" type="submit" disabled={busy}><Plus size={17} aria-hidden="true" />{busy ? 'Creating profile…' : 'Create and publish gym profile'}</button>
    </form>
  </section>;
}
