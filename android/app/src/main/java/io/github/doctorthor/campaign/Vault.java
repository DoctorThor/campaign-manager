package io.github.doctorthor.campaign;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyStore;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** Keeps the GitHub token encrypted with a key that never leaves the phone's own key store. */
final class Vault {
    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("vault", Context.MODE_PRIVATE); }

    private static SecretKey key() throws Exception {
        KeyStore k = KeyStore.getInstance("AndroidKeyStore");
        k.load(null);
        if (k.getKey("token", null) instanceof SecretKey s) return s;
        KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        g.init(new KeyGenParameterSpec.Builder("token", KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
        return g.generateKey();
    }

    static void set(Context c, String v) throws Exception {
        if (v == null) { prefs(c).edit().clear().commit(); return; }
        Cipher x = Cipher.getInstance("AES/GCM/NoPadding");
        x.init(Cipher.ENCRYPT_MODE, key());
        byte[] b = x.doFinal(v.getBytes(StandardCharsets.UTF_8));
        if (!prefs(c).edit().putString("iv", Base64.encodeToString(x.getIV(), Base64.NO_WRAP)).putString("token", Base64.encodeToString(b, Base64.NO_WRAP)).commit()) throw new GeneralSecurityException("not saved");
    }

    static String get(Context c) {
        String iv = prefs(c).getString("iv", null), t = prefs(c).getString("token", null);
        if (iv == null || t == null) return null;
        try {
            Cipher x = Cipher.getInstance("AES/GCM/NoPadding");
            x.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, Base64.decode(iv, Base64.NO_WRAP)));
            return new String(x.doFinal(Base64.decode(t, Base64.NO_WRAP)), StandardCharsets.UTF_8);
        } catch (Exception e) { return null; }
    }
}
