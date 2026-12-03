import { Resend } from 'resend';

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function stripLineBreaks(value) {
  return String(value).replace(/[\r\n]+/g, ' ').trim();
}

function parseBody(body) {
  if (!body) return {};
  if (typeof body === 'string') {
    try {
      const parsed = JSON.parse(body);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
  return typeof body === 'object' && !Array.isArray(body) ? body : {};
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.error('RESEND_API_KEY is not configured.');
    return res.status(500).json({ error: 'Email service is not configured.' });
  }

  const payload = parseBody(req.body);
  if (payload === null) {
    return res.status(400).json({ error: 'Invalid JSON request body.' });
  }

  if (payload.website) {
    return res.status(400).json({ error: 'Invalid submission.' });
  }

  try {
    const cleanName = stripLineBreaks(payload.name ?? '').slice(0, 120);
    const cleanEmail = stripLineBreaks(payload.email ?? '').slice(0, 254);
    const cleanBusiness = stripLineBreaks(payload.businessName ?? '').slice(0, 150);
    const cleanPhone = stripLineBreaks(payload.phone ?? '').slice(0, 30);
    const cleanService = stripLineBreaks(payload.service ?? '').slice(0, 100);
    const cleanBudget = stripLineBreaks(payload.budget ?? '').slice(0, 100);
    const cleanDetails = String(payload.details ?? '').trim().slice(0, 3000);

    if (!cleanName || !cleanEmail) {
      return res.status(400).json({ error: 'Name and email are required.' });
    }

    if (!/^[^\s@<>()[\]\\,;:"']+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      return res.status(400).json({ error: 'Please provide a valid email address.' });
    }

    const formattedDetails = cleanDetails
      ? escapeHtml(cleanDetails).replace(/\r?\n/g, '<br />')
      : 'No details provided.';

    const htmlContent = `
      <h2>New Contact Inquiry from INFOB</h2>
      <p><strong>Name:</strong> ${escapeHtml(cleanName)}</p>
      <p><strong>Email:</strong> ${escapeHtml(cleanEmail)}</p>
      <p><strong>Phone/WhatsApp:</strong> ${cleanPhone ? escapeHtml(cleanPhone) : 'Not provided'}</p>
      <p><strong>Business Name:</strong> ${cleanBusiness ? escapeHtml(cleanBusiness) : 'Not provided'}</p>
      <p><strong>Service Requested:</strong> ${cleanService ? escapeHtml(cleanService) : 'Not specified'}</p>
      <p><strong>Budget Range:</strong> ${cleanBudget ? escapeHtml(cleanBudget) : 'Not specified'}</p>
      <h3>Project Details:</h3>
      <p>${formattedDetails}</p>
    `;

    const fromAddress =
      process.env.RESEND_FROM_EMAIL || 'INFOB Contact Form <onboarding@resend.dev>';
    const toAddresses = process.env.RESEND_TO_EMAIL
      ? process.env.RESEND_TO_EMAIL.split(',').map((addr) => addr.trim()).filter(Boolean)
      : ['mohammedsahal1243@gmail.com'];

    const resend = new Resend(apiKey);
    const { data, error } = await resend.emails.send({
      from: fromAddress,
      to: toAddresses,
      subject: `New Project Inquiry from ${cleanName}`,
      html: htmlContent,
      replyTo: cleanEmail,
    });

    if (error) {
      console.error('Resend API Error:', error);
      return res.status(400).json({ error: error.message || 'Failed to send email.' });
    }

    return res.status(200).json({
      success: true,
      message: 'Message sent successfully.',
      id: data?.id,
    });
  } catch (error) {
    console.error('Server Error:', error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}
