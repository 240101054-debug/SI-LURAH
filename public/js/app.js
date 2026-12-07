document.documentElement.classList.add('js-enabled');


const autofillButton = document.getElementById('autofillButton');
if (autofillButton) {
  autofillButton.addEventListener('click', async () => {
    const message = document.getElementById('autofillMessage');
    const nik = document.getElementById('nik')?.value || '';
    const kk = document.getElementById('autofillKk')?.value || '';
    autofillButton.disabled = true;
    message.textContent = 'Mencocokkan data kalurahan...';
    try {
      const response = await fetch('/api/penduduk/autofill', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ nik, kk }),
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.message || 'Data tidak ditemukan.');
      const data = result.data;
      if (data.name) document.getElementById('name').value = data.name;
      if (data.address) document.getElementById('address').value = data.address;
      const dusun = document.getElementById('extra-dusun');
      if (dusun && data.hamlet) dusun.value = data.hamlet;
      const rtRw = document.getElementById('extra-rtRw');
      if (rtRw && data.rt && data.rw) rtRw.value = `RT ${data.rt}/RW ${data.rw}`;
      message.textContent = 'Data berhasil diisi otomatis. Periksa kembali sebelum mengirim pengajuan.';
    } catch (error) {
      message.textContent = error.message;
    } finally {
      autofillButton.disabled = false;
    }
  });
}
