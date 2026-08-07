const dns = require("dns");

dns.setServers(["8.8.8.8", "8.8.4.4"]);

const originalLookup = dns.lookup;

dns.lookup = function (hostname, options, callback) {
  if (typeof options === "function") {
    callback = options;
    options = {};
  }

  const family = (options && options.family) || 0;
  const resolveFn = family === 6 ? dns.resolve6 : dns.resolve4;

  resolveFn.call(dns, hostname, (err, addresses) => {
    if (err || !addresses || !addresses.length) {
      return originalLookup.call(dns, hostname, options, callback);
    }
    if (options && options.all) {
      return callback(
        null,
        addresses.map((address) => ({ address, family: family === 6 ? 6 : 4 })),
      );
    }
    callback(null, addresses[0], family === 6 ? 6 : 4);
  });
};
