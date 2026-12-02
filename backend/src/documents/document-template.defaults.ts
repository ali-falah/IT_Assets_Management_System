export const DOCUMENT_TYPES = {
  assetDelivery: 'asset_delivery',
} as const;

export const DEFAULT_DELIVERY_TEMPLATE = {
  headerTitle: 'ICCEnergy IT Asset Delivery Confirmation & Usage Policy',
  headerTag: 'Public - Unrestricted',
  deliveryTitle: 'Delivery Confirmation',
  deliveryIntro:
    'This document serves as confirmation that the following IT hardware asset has been delivered to the employee.',
  deliveryAckText:
    'I hereby acknowledge receipt of the above-listed IT hardware asset. I understand that it is my responsibility to take care of the device and report any issues or damages to the IT Department immediately.',
  policyTitle: 'IT Hardware Usage Policy',
  policyBody: `1. Purpose:
The purpose of this policy is to define the proper use and management of IT hardware assets provided by ICCEnergy.

2. Scope:
This policy applies to all employees who are assigned any IT hardware, including laptops, desktops, monitors, peripherals, and accessories.

3. General Guidelines:
- Employees must use IT hardware primarily for company business purposes.
- All data generated, stored, or processed on the device must be saved under the organization's OneDrive for Business account.
- Hardware should be handled with care and protected from damage, theft, or loss.
- Do not install unauthorized software or make modifications to the device configuration.
- Keep the device secure and do not leave it unattended in public areas.
- Report any malfunction, damage, or theft immediately to the IT Department.

4. Data Security:
- All organizational data must be stored only in approved cloud storage (ICCEnergy OneDrive for Business or SharePoint Sites).
- Local storage of sensitive data on the device is discouraged.
- Sharing or transmitting company data through unauthorized channels (personal email, external drives) is strictly prohibited.
- Devices must be locked (password protected) when unattended.
- IT Department reserves the right to audit devices to ensure compliance with data security standards.
- In case of loss or theft of the device, immediately notify the IT Department for data protection and device tracking actions.

5. Return of Assets:
- All IT hardware must be returned in good condition upon resignation, termination, or upon request by the IT Department.
- Any missing or damaged items may be subject to replacement fees.

6. Compliance:
Failure to comply with this policy may result in disciplinary action, including but not limited to revocation of hardware privileges and/or termination of employment.

For any questions or clarifications regarding this policy, please contact the ICCEnergy IT Department.`,
  acknowledgmentTitle: 'Acknowledgment of Receipt & Compliance',
  acknowledgmentText:
    'I, the undersigned, acknowledge receipt of the above-listed IT hardware asset and confirm that I have read, understood, and agree to comply with the ICCEnergy IT Hardware Usage Policy as outlined in this document.',
  footerText:
    'For support or inquiries, contact ICCEnergy IT Department: it.support@icc.energy',
  itRepresentativeName: '',
  previewEmployeeName: 'Sample Employee',
};
