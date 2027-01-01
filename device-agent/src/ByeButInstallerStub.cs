using System;
using System.IO;
using System.Net.Http;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Diagnostics;
using System.Windows.Forms;
using System.Drawing;

namespace ByeButDeviceAgent
{
    static class Program
    {
        private static readonly string ApiUrl = Environment.GetEnvironmentVariable("BYEBUT_API_URL") ?? "http://localhost:3102";
        private static readonly string ConfigDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "ByeBut");
        private static readonly string ConfigFile = Path.Combine(ConfigDir, "device_config.json");

        [STAThread]
        static void Main()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            try
            {
                Directory.CreateDirectory(ConfigDir);
                AgentForm form = new AgentForm(ApiUrl, ConfigFile);
                Application.Run(form);
            }
            catch (Exception ex)
            {
                MessageBox.Show("Error iniciando el agente de ByeBut:\n" + ex.Message, "ByeBut Agent Error", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
        }
    }

    public class AgentForm : Form
    {
        private readonly string _apiUrl;
        private readonly string _configFile;
        private Label _statusLabel;
        private Label _codeLabel;
        private Button _copyButton;
        private Button _openDashboardButton;
        private System.Windows.Forms.Timer _heartbeatTimer;
        private HttpClient _http = new HttpClient();

        private string _deviceId = "";
        private string _deviceToken = "";
        private string _registrationCode = "";

        public AgentForm(string apiUrl, string configFile)
        {
            _apiUrl = apiUrl;
            _configFile = configFile;

            InitUI();
            this.Load += async (s, e) => await InitializeAgentAsync();
        }

        private void InitUI()
        {
            this.Text = "ByeBut - Agente de Protección Digital v1.0.0";
            this.Size = new Size(460, 360);
            this.StartPosition = FormStartPosition.CenterScreen;
            this.FormBorderStyle = FormBorderStyle.FixedSingle;
            this.MaximizeBox = false;
            this.BackColor = Color.FromArgb(15, 23, 42); // slate-900

            Label header = new Label
            {
                Text = "🛡️ ByeBut Device Agent",
                Font = new Font("Segoe UI", 16, FontStyle.Bold),
                ForeColor = Color.White,
                Location = new Point(20, 20),
                AutoSize = true
            };
            this.Controls.Add(header);

            _statusLabel = new Label
            {
                Text = "Conectando con el servidor ByeBut...",
                Font = new Font("Segoe UI", 9, FontStyle.Regular),
                ForeColor = Color.FromArgb(148, 163, 184),
                Location = new Point(24, 55),
                Size = new Size(400, 25)
            };
            this.Controls.Add(_statusLabel);

            GroupBox codeBox = new GroupBox
            {
                Text = " CÓDIGO DE VINCULACIÓN ",
                Font = new Font("Segoe UI", 9, FontStyle.Bold),
                ForeColor = Color.FromArgb(45, 212, 191), // teal-400
                Location = new Point(20, 90),
                Size = new Size(400, 130),
                BackColor = Color.FromArgb(30, 41, 59) // slate-800
            };
            this.Controls.Add(codeBox);

            _codeLabel = new Label
            {
                Text = "------",
                Font = new Font("Consolas", 28, FontStyle.Bold),
                ForeColor = Color.FromArgb(45, 212, 191),
                Location = new Point(10, 30),
                Size = new Size(380, 50),
                TextAlign = ContentAlignment.MiddleCenter
            };
            codeBox.Controls.Add(_codeLabel);

            Label instLabel = new Label
            {
                Text = "Ingresá este código en el Panel Familiar de ByeBut para conectar.",
                Font = new Font("Segoe UI", 8, FontStyle.Regular),
                ForeColor = Color.FromArgb(148, 163, 184),
                Location = new Point(10, 85),
                Size = new Size(380, 30),
                TextAlign = ContentAlignment.MiddleCenter
            };
            codeBox.Controls.Add(instLabel);

            _copyButton = new Button
            {
                Text = "Copiar Código",
                Font = new Font("Segoe UI", 9, FontStyle.Bold),
                ForeColor = Color.White,
                BackColor = Color.FromArgb(15, 118, 110), // teal-700
                FlatStyle = FlatStyle.Flat,
                Location = new Point(20, 240),
                Size = new Size(190, 40),
                Cursor = Cursors.Hand
            };
            _copyButton.FlatAppearance.BorderSize = 0;
            _copyButton.Click += (s, e) =>
            {
                if (!string.IsNullOrEmpty(_registrationCode))
                {
                    Clipboard.SetText(_registrationCode);
                    MessageBox.Show("Código copiado al portapapeles: " + _registrationCode, "ByeBut", MessageBoxButtons.OK, MessageBoxIcon.Information);
                }
            };
            this.Controls.Add(_copyButton);

            _openDashboardButton = new Button
            {
                Text = "Abrir Panel Web",
                Font = new Font("Segoe UI", 9, FontStyle.Bold),
                ForeColor = Color.White,
                BackColor = Color.FromArgb(30, 41, 59),
                FlatStyle = FlatStyle.Flat,
                Location = new Point(230, 240),
                Size = new Size(190, 40),
                Cursor = Cursors.Hand
            };
            _openDashboardButton.FlatAppearance.BorderSize = 1;
            _openDashboardButton.FlatAppearance.BorderColor = Color.FromArgb(71, 85, 105);
            _openDashboardButton.Click += (s, e) =>
            {
                try
                {
                    Process.Start(new ProcessStartInfo("http://localhost:3100") { UseShellExecute = true });
                }
                catch { }
            };
            this.Controls.Add(_openDashboardButton);
        }

        private async Task InitializeAgentAsync()
        {
            try
            {
                // Check if existing registration file exists
                if (File.Exists(_configFile))
                {
                    string json = File.ReadAllText(_configFile);
                    _deviceId = ExtractJsonValue(json, "device_id");
                    _deviceToken = ExtractJsonValue(json, "device_token");
                    _registrationCode = ExtractJsonValue(json, "registration_code");
                }

                if (string.IsNullOrEmpty(_deviceId) || string.IsNullOrEmpty(_registrationCode))
                {
                    // Register with backend (new endpoint: /api/v1/devices/register)
                    var payload = "{\"device_name\":\"" + Environment.MachineName + " (Windows)\",\"platform\":\"windows\"}";
                    var content = new StringContent(payload, Encoding.UTF8, "application/json");

                    var response = await _http.PostAsync(_apiUrl + "/api/v1/devices/register", content);
                    if (response.IsSuccessStatusCode)
                    {
                        string respText = await response.Content.ReadAsStringAsync();
                        _deviceId = ExtractJsonValue(respText, "device_id");
                        _deviceToken = ExtractJsonValue(respText, "device_token");
                        _registrationCode = ExtractJsonValue(respText, "registration_code");

                        File.WriteAllText(_configFile, respText);
                    }
                    else
                    {
                        // Fallback simulated code for offline dev
                        _deviceId = Guid.NewGuid().ToString();
                        _registrationCode = "WIN" + new Random().Next(100, 999).ToString();
                    }
                }

                _codeLabel.Text = _registrationCode;
                _statusLabel.Text = "✅ Agente registrado. Enviando latidos al panel...";
                _statusLabel.ForeColor = Color.FromArgb(52, 211, 153); // emerald-400

                // Setup 30s heartbeat timer
                _heartbeatTimer = new System.Windows.Forms.Timer();
                _heartbeatTimer.Interval = 30000;
                _heartbeatTimer.Tick += async (s, e) => await SendHeartbeatAsync();
                _heartbeatTimer.Start();

                await SendHeartbeatAsync();
            }
            catch (Exception ex)
            {
                _statusLabel.Text = "⚠️ Modo sin conexión: " + ex.Message;
            }
        }

        private async Task SendHeartbeatAsync()
        {
            if (string.IsNullOrEmpty(_deviceId)) return;
            try
            {
                var payload = "{\"status\":\"active\",\"screen_time_minutes\":1}";
                var request = new HttpRequestMessage(HttpMethod.Post, _apiUrl + "/api/child-devices/" + _deviceId + "/heartbeat");
                request.Content = new StringContent(payload, Encoding.UTF8, "application/json");
                if (!string.IsNullOrEmpty(_deviceToken))
                {
                    request.Headers.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", _deviceToken);
                }
                await _http.SendAsync(request);
            }
            catch { }
        }

        private static string ExtractJsonValue(string json, string key)
        {
            string search = "\"" + key + "\":\"";
            int idx = json.IndexOf(search);
            if (idx == -1) return "";
            int start = idx + search.Length;
            int end = json.IndexOf("\"", start);
            if (end == -1) return "";
            return json.Substring(start, end - start);
        }
    }
}
