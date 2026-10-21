package dev.pawan.rupixo.common_lib.config;

import org.springframework.security.crypto.encrypt.AesBytesEncryptor;
import org.springframework.security.crypto.encrypt.BytesEncryptor;
import org.springframework.security.crypto.keygen.KeyGenerators;

import javax.crypto.spec.SecretKeySpec;
import java.util.Base64;

public class AesEncryptionConfig {
    public BytesEncryptor masterKeyEncryptor(String masterKey){
//        byte[] masterKeyBytes = masterKey.getBytes(StandardCharsets.UTF_8);  -> need to do a base64 decode
        byte[] masterKeyBytes = Base64.getDecoder().decode(masterKey);
        SecretKeySpec secretKey = new SecretKeySpec(masterKeyBytes, "AES");
        return new AesBytesEncryptor(secretKey, KeyGenerators.secureRandom(12),
                AesBytesEncryptor.CipherAlgorithm.GCM);
    }
}