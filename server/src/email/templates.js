const wrapHtml = (title, bodyHtml) => `
<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px;background:#f8fafc;font-family:Inter,Arial,sans-serif;color:#172b4d;">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
      <div style="background:#163b65;color:#ffffff;padding:18px 24px;">
        <strong style="font-size:18px;letter-spacing:0.2px;">SmartQ</strong>
      </div>
      <div style="padding:24px;">
        <h2 style="margin:0 0 12px;font-size:18px;color:#163b65;">${title}</h2>
        ${bodyHtml}
      </div>
      <div style="padding:14px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;">
        This is an automated message from SmartQ. Please do not reply directly.
      </div>
    </div>
  </body>
</html>
`.trim();

export const buildVerificationEmail = ({ name, verifyUrl }) => ({
  subject: 'Verify your SmartQ email address',
  text: `Hello ${name || 'there'},\n\nPlease verify your email address by opening this link (valid for 24 hours):\n${verifyUrl}\n\nIf you did not create a SmartQ account, you can safely ignore this email.`,
  html: wrapHtml(
    'Verify your email address',
    `<p style="margin:0 0 12px;">Hello ${name || 'there'},</p>
     <p style="margin:0 0 18px;color:#64748b;">Please verify your email address to unlock queue joining, appointment booking, and organization management. This link expires in 24 hours.</p>
     <p style="margin:0 0 18px;">
       <a href="${verifyUrl}" style="display:inline-block;padding:10px 20px;background:#2563eb;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;">Verify Email</a>
     </p>
     <p style="margin:0;font-size:12px;color:#64748b;word-break:break-all;">Or copy this link: ${verifyUrl}</p>`
  ),
});

export const buildAppointmentConfirmationEmail = ({
  name,
  organizationName,
  branchName,
  serviceName,
  appointmentReference,
  appointmentDate,
  startTime,
  endTime,
}) => ({
  subject: `Appointment Confirmed: ${appointmentReference}`,
  text: `Hello ${name},\n\nYour appointment is confirmed.\nReference: ${appointmentReference}\nOrganization: ${organizationName}\nBranch: ${branchName}\nService: ${serviceName}\nDate: ${appointmentDate}\nTime: ${startTime} - ${endTime}\n\nPlease check in upon arrival.`,
  html: wrapHtml(
    'Appointment Confirmed',
    `<p style="margin:0 0 12px;">Hello ${name},</p>
     <p style="margin:0 0 12px;">Your appointment has been confirmed with reference <strong style="color:#163b65;">${appointmentReference}</strong>.</p>
     <ul style="margin:0 0 16px;padding-left:18px;color:#172b4d;line-height:1.6;">
       <li><strong>Organization:</strong> ${organizationName}</li>
       <li><strong>Branch:</strong> ${branchName}</li>
       <li><strong>Service:</strong> ${serviceName}</li>
       <li><strong>Date:</strong> ${appointmentDate}</li>
       <li><strong>Time:</strong> ${startTime} – ${endTime}</li>
     </ul>
     <p style="margin:0;color:#64748b;font-size:13px;">Please check in through SmartQ when you arrive.</p>`
  ),
});

export const buildAppointmentCancelledEmail = ({
  name,
  appointmentReference,
  serviceName,
  appointmentDate,
  startTime,
}) => ({
  subject: `Appointment Cancelled: ${appointmentReference}`,
  text: `Hello ${name},\n\nYour appointment ${appointmentReference} for ${serviceName} on ${appointmentDate} at ${startTime} has been cancelled.`,
  html: wrapHtml(
    'Appointment Cancelled',
    `<p style="margin:0 0 12px;">Hello ${name},</p>
     <p style="margin:0;">Your appointment <strong>${appointmentReference}</strong> for ${serviceName} on ${appointmentDate} at ${startTime} has been cancelled.</p>`
  ),
});

export const buildQueueJoinedEmail = ({
  name,
  organizationName,
  branchName,
  serviceName,
  tokenNumber,
}) => ({
  subject: `Queue Token Issued: ${tokenNumber}`,
  text: `Hello ${name},\n\nYou have joined the queue.\nToken: ${tokenNumber}\nOrganization: ${organizationName}\nBranch: ${branchName}\nService: ${serviceName}\nStatus: WAITING\n\nTrack your live position in SmartQ.`,
  html: wrapHtml(
    `Token Issued: ${tokenNumber}`,
    `<p style="margin:0 0 12px;">Hello ${name},</p>
     <p style="margin:0 0 12px;">You have successfully joined the queue with token <strong style="color:#14b8a6;">${tokenNumber}</strong>.</p>
     <ul style="margin:0 0 16px;padding-left:18px;line-height:1.6;">
       <li><strong>Organization:</strong> ${organizationName}</li>
       <li><strong>Branch:</strong> ${branchName}</li>
       <li><strong>Service:</strong> ${serviceName}</li>
       <li><strong>Status:</strong> WAITING</li>
     </ul>`
  ),
});

export const buildQueueCalledEmail = ({
  name,
  serviceName,
  tokenNumber,
  counterLabel,
  isRecall = false,
}) => ({
  subject: isRecall
    ? `Token Recalled: ${tokenNumber}`
    : `Your Token Is Called: ${tokenNumber}`,
  text: `Hello ${name},\n\nYour token ${tokenNumber} for ${serviceName} has been ${
    isRecall ? 'recalled' : 'called'
  }${counterLabel ? ` at ${counterLabel}` : ''}. Please proceed to the counter.`,
  html: wrapHtml(
    isRecall ? `Token Recalled: ${tokenNumber}` : `Token Called: ${tokenNumber}`,
    `<p style="margin:0 0 12px;">Hello ${name},</p>
     <p style="margin:0;">Your token <strong style="color:#2563eb;">${tokenNumber}</strong> for ${serviceName} has been ${
       isRecall ? 'recalled' : 'called'
     }${counterLabel ? ` at <strong>${counterLabel}</strong>` : ''}. Please proceed to the counter.</p>`
  ),
});
